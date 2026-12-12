import { db } from '../db/dexie'
import { getAuthToken } from '../features/auth/authStore'
import { resolveConflict as resolveConflictApi, syncPull, syncPush } from '../lib/api'
import type { Customer, Product, SyncMutation } from '../types/contract'

export interface SyncSummary {
  status: 'completed' | 'skipped'
  pushed: number
  applied: number
  duplicates: number
  conflicts: number
  pulledAt?: string
}

let inFlight: Promise<SyncSummary> | null = null

async function executeSync(): Promise<SyncSummary> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { status: 'skipped', pushed: 0, applied: 0, duplicates: 0, conflicts: 0 }
  }

  const simOffline = await db.appMeta.get('simulateOffline')
  if (simOffline?.value === true || !getAuthToken()) {
    return { status: 'skipped', pushed: 0, applied: 0, duplicates: 0, conflicts: 0 }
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
      [db.customers, db.products, db.ledgerEntries, db.syncQueue, db.auditLogs],
      async () => {
        for (const result of pushResponse.results) {
          const mutation = mutationMap.get(result.idempotencyKey)
          if (!mutation) continue

          if (result.status === 'applied') {
            applied += 1
            await db.syncQueue.update(result.idempotencyKey, { status: 'synced' })
            if (mutation.entityType === 'customer') {
              await db.customers.update(mutation.entityId, {
                ...(result.serverVersion !== undefined ? { version: result.serverVersion } : {}),
                syncStatus: 'synced',
              })
            } else if (mutation.entityType === 'product') {
              await db.products.update(mutation.entityId, {
                ...(result.serverVersion !== undefined ? { version: result.serverVersion } : {}),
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
              summary: `Sync conflict on ${mutation.entityType}`,
              before: mutation.payload,
              after: result.serverSnapshot ?? {},
              timestamp: new Date().toISOString(),
              synced: false,
            })
          }
        }

        for (const auditId of pushResponse.syncedAuditIds) {
          await db.auditLogs.update(auditId, { synced: true })
        }

        if (pendingMutations.length > 0) {
          await db.auditLogs.put({
            id: crypto.randomUUID(),
            action: 'SYNC_PUSH',
            entityType: 'sync',
            entityId: 'outbox',
            summary: `Synced ${applied} mutation(s) to server`,
            before: null,
            after: { pushed: pendingMutations.length, applied, duplicates, conflicts },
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
    [db.customers, db.products, db.ledgerEntries, db.auditLogs, db.appMeta],
    async () => {
      for (const remote of pulled.customers) {
        const local = await db.customers.get(remote.id)
        if (!local || (local.syncStatus !== 'pending' && local.syncStatus !== 'conflict')) {
          await db.customers.put({ ...remote, syncStatus: 'synced' })
        }
      }
      for (const remote of pulled.products) {
        const local = await db.products.get(remote.id)
        if (!local || (local.syncStatus !== 'pending' && local.syncStatus !== 'conflict')) {
          await db.products.put({ ...remote, syncStatus: 'synced' })
        }
      }
      for (const remote of pulled.ledgerEntries) {
        const local = await db.ledgerEntries.get(remote.id)
        if (!local || (local.syncStatus !== 'pending' && local.syncStatus !== 'conflict')) {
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
    status: 'completed',
    pushed: pendingMutations.length,
    applied,
    duplicates,
    conflicts,
    pulledAt: pulled.serverTime,
  }
}

export function runSync(): Promise<SyncSummary> {
  if (inFlight) return inFlight
  inFlight = executeSync().finally(() => {
    inFlight = null
  })
  return inFlight
}

export async function resolveConflict(
  mutation: SyncMutation,
  resolution: 'KEEP_LOCAL' | 'KEEP_SERVER',
): Promise<void> {
  if (
    !mutation.conflictData ||
    (mutation.entityType !== 'customer' && mutation.entityType !== 'product')
  ) {
    throw new Error('Invalid conflict record.')
  }

  const response = await resolveConflictApi({
    idempotencyKey: mutation.idempotencyKey,
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    resolution,
    resolvedPayload: mutation.payload,
    serverVersion: mutation.conflictData.serverVersion,
  })

  await db.transaction(
    'rw',
    [db.customers, db.products, db.syncQueue, db.auditLogs],
    async () => {
      if (mutation.entityType === 'customer') {
        await db.customers.put({
          ...(response.record as unknown as Customer),
          version: response.serverVersion,
          syncStatus: 'synced',
        })
      } else {
        await db.products.put({
          ...(response.record as unknown as Product),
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
        after: response.record,
        timestamp: new Date().toISOString(),
        synced: false,
      })
    },
  )
}
