import { db } from '../db/dexie'
import { resolveConflict, syncPull, syncPush } from '../lib/api'
import type { SyncMutation } from '../types/contract'

export interface SyncSummary {
  pushed: number
  applied: number
  duplicates: number
  conflicts: number
  pulledAt?: string
  skippedReason?: string
}

export async function runSync(): Promise<SyncSummary> {
  if (!navigator.onLine) {
    return { pushed: 0, applied: 0, duplicates: 0, conflicts: 0, skippedReason: 'offline' }
  }

  const simOffline = await db.appMeta.get('simulateOffline')
  if (simOffline?.value === true) {
    return { pushed: 0, applied: 0, duplicates: 0, conflicts: 0, skippedReason: 'simulated_offline' }
  }

  const pendingMutations = await db.syncQueue.where('status').equals('pending').sortBy('createdAt')
  const unsyncedAudits = await db.auditLogs.filter((log) => !log.synced).toArray()

  let applied = 0
  let duplicates = 0
  let conflicts = 0

  if (pendingMutations.length > 0 || unsyncedAudits.length > 0) {
    const pushResponse = await syncPush({
      mutations: pendingMutations.map(({ status: _s, conflictData: _c, ...rest }) => rest),
      auditLogs: unsyncedAudits.map(({ synced: _s, ...rest }) => rest),
    })

    const mutationMap = new Map(pendingMutations.map((m) => [m.idempotencyKey, m]))

    await db.transaction(
      'rw',
      db.syncQueue,
      db.customers,
      db.products,
      db.ledgerEntries,
      db.auditLogs,
      async () => {
        for (const result of pushResponse.results) {
          const mutation = mutationMap.get(result.idempotencyKey)
          if (!mutation) continue

          if (result.status === 'applied') {
            applied += 1
            await db.syncQueue.update(result.idempotencyKey, { status: 'synced' })
            if (mutation.entityType === 'customer') {
              await db.customers.update(mutation.entityId, {
                ...(result.serverVersion ? { version: result.serverVersion } : {}),
                syncStatus: 'synced',
              })
            } else if (mutation.entityType === 'product') {
              await db.products.update(mutation.entityId, {
                ...(result.serverVersion ? { version: result.serverVersion } : {}),
                syncStatus: 'synced',
              })
            } else if (mutation.entityType === 'ledger') {
              await db.ledgerEntries.update(mutation.entityId, { syncStatus: 'synced' })
            }
          } else if (result.status === 'duplicate_ignored') {
            duplicates += 1
            await db.syncQueue.update(result.idempotencyKey, { status: 'synced' })
            await db.auditLogs.put({
              id: crypto.randomUUID(),
              action: 'DUPLICATE_IGNORED',
              entityType: 'sync',
              entityId: result.idempotencyKey,
              summary: 'Duplicate packet ignored by server',
              before: null,
              after: { idempotencyKey: result.idempotencyKey },
              timestamp: new Date().toISOString(),
              synced: false,
            })
          } else if (result.status === 'conflict') {
            conflicts += 1
            const conflictData = {
              serverVersion: result.serverVersion ?? 1,
              serverSnapshot: result.serverSnapshot ?? {},
              localSnapshot: mutation.payload,
              reason: result.reason ?? 'Version mismatch',
            }
            await db.syncQueue.update(result.idempotencyKey, {
              status: 'conflict',
              conflictData,
            })
            if (mutation.entityType === 'customer') {
              await db.customers.update(mutation.entityId, { syncStatus: 'conflict' })
            } else if (mutation.entityType === 'product') {
              await db.products.update(mutation.entityId, { syncStatus: 'conflict' })
            }
            await db.auditLogs.put({
              id: crypto.randomUUID(),
              action: 'CONFLICT_DETECTED',
              entityType: mutation.entityType,
              entityId: mutation.entityId,
              summary: `Sync conflict on ${mutation.entityType} (${conflictData.reason})`,
              before: mutation.payload,
              after: conflictData.serverSnapshot,
              timestamp: new Date().toISOString(),
              synced: false,
            })
          }
        }

        for (const auditId of pushResponse.syncedAuditIds) {
          await db.auditLogs.update(auditId, { synced: true })
        }

        if (applied > 0) {
          await db.auditLogs.put({
            id: crypto.randomUUID(),
            action: 'SYNC_PUSH',
            entityType: 'sync',
            entityId: 'outbox',
            summary: `Synced ${applied} mutation(s) to server`,
            before: null,
            after: { applied, duplicates, conflicts },
            timestamp: new Date().toISOString(),
            synced: false,
          })
        }
      },
    )
  }

  const lastSyncMeta = await db.appMeta.get('lastSyncAt')
  const since = typeof lastSyncMeta?.value === 'string' ? lastSyncMeta.value : undefined
  const pulled = await syncPull(since)

  await db.transaction(
    'rw',
    db.customers,
    db.products,
    db.ledgerEntries,
    db.auditLogs,
    db.appMeta,
    async () => {
      for (const remote of pulled.customers) {
        const local = await db.customers.get(remote.id)
        if (!local || local.syncStatus === 'synced') {
          await db.customers.put({ ...remote, syncStatus: 'synced' })
        }
      }
      for (const remote of pulled.products) {
        const local = await db.products.get(remote.id)
        if (!local || local.syncStatus === 'synced') {
          await db.products.put({ ...remote, syncStatus: 'synced' })
        }
      }
      for (const remote of pulled.ledgerEntries) {
        const local = await db.ledgerEntries.get(remote.id)
        if (!local || local.syncStatus === 'synced') {
          await db.ledgerEntries.put({ ...remote, syncStatus: 'synced' })
        }
      }
      for (const remote of pulled.auditLogs) {
        const local = await db.auditLogs.get(remote.id)
        if (!local) {
          await db.auditLogs.put({ ...remote, synced: true })
        }
      }
      await db.appMeta.put({ key: 'lastSyncAt', value: pulled.serverTime })
    },
  )

  return {
    pushed: pendingMutations.length,
    applied,
    duplicates,
    conflicts,
    pulledAt: pulled.serverTime,
  }
}

export async function resolveConflictLocal(
  mutation: SyncMutation,
  resolution: 'KEEP_LOCAL' | 'KEEP_SERVER',
): Promise<void> {
  if (!mutation.conflictData || (mutation.entityType !== 'customer' && mutation.entityType !== 'product')) {
    throw new Error('Invalid conflict record.')
  }

  const response = await resolveConflict({
    idempotencyKey: mutation.idempotencyKey,
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    resolution,
    resolvedPayload: mutation.payload,
    serverVersion: mutation.conflictData.serverVersion,
  })

  await db.transaction('rw', db.customers, db.products, db.syncQueue, db.auditLogs, async () => {
    const resolvedRecord = response.record as Record<string, unknown>
    if (mutation.entityType === 'customer') {
      await db.customers.put({
        ...(resolvedRecord as unknown as Parameters<typeof db.customers.put>[0]),
        version: response.serverVersion,
        syncStatus: 'synced',
      })
    } else {
      await db.products.put({
        ...(resolvedRecord as unknown as Parameters<typeof db.products.put>[0]),
        version: response.serverVersion,
        syncStatus: 'synced',
      })
    }

    await db.syncQueue.update(mutation.idempotencyKey, {
      status: 'synced',
      conflictData: undefined,
    })

    await db.auditLogs.put({
      id: crypto.randomUUID(),
      action: 'CONFLICT_RESOLVED',
      entityType: mutation.entityType,
      entityId: mutation.entityId,
      summary: `Resolved ${mutation.entityType} conflict (${resolution})`,
      before: mutation.conflictData?.serverSnapshot ?? null,
      after: resolvedRecord,
      timestamp: new Date().toISOString(),
      synced: false,
    })
  })
}
