import * as Network from 'expo-network'
import { getAppMeta, getDb, newId, notifyDbChange, setAppMeta } from '../db/sqlite'
import { resolveConflictApi, syncPull, syncPush } from '../lib/api'
import { getAuthToken } from '../lib/authStore'
import type { AuditLog, Customer, Product, SyncMutation } from '../types/contract'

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
  const netState = await Network.getNetworkStateAsync()
  if (netState.isConnected === false) {
    return { status: 'skipped', pushed: 0, applied: 0, duplicates: 0, conflicts: 0 }
  }

  const simOffline = await getAppMeta<boolean>('simulateOffline')
  if (simOffline === true || !getAuthToken()) {
    return { status: 'skipped', pushed: 0, applied: 0, duplicates: 0, conflicts: 0 }
  }

  const db = await getDb()
  const rawQueue = await db.getAllAsync<Record<string, unknown>>(
    "SELECT * FROM sync_queue WHERE status = 'pending' ORDER BY createdAt ASC",
  )
  const rawAudits = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM audit_logs WHERE synced = 0',
  )

  const pendingMutations: SyncMutation[] = rawQueue.map((row) => ({
    idempotencyKey: String(row.idempotencyKey),
    entityType: row.entityType as SyncMutation['entityType'],
    entityId: String(row.entityId),
    mutationType: row.mutationType as SyncMutation['mutationType'],
    baseVersion: Number(row.baseVersion),
    payload: JSON.parse(String(row.payload || '{}')) as Record<string, unknown>,
    createdAt: String(row.createdAt),
    status: row.status as SyncMutation['status'],
  }))

  const unsyncedAudits: AuditLog[] = rawAudits.map((row) => ({
    id: String(row.id),
    action: row.action as AuditLog['action'],
    entityType: row.entityType as AuditLog['entityType'],
    entityId: String(row.entityId),
    summary: String(row.summary),
    before: row.before ? (JSON.parse(String(row.before)) as Record<string, unknown>) : null,
    after: row.after ? (JSON.parse(String(row.after)) as Record<string, unknown>) : null,
    timestamp: String(row.timestamp),
    synced: false,
  }))

  let applied = 0
  let duplicates = 0
  let conflicts = 0

  if (pendingMutations.length > 0 || unsyncedAudits.length > 0) {
    const pushResponse = await syncPush({
      mutations: pendingMutations.map(({ status: _s, conflictData: _c, ...rest }) => rest),
      auditLogs: unsyncedAudits.map(({ synced: _s, ...rest }) => rest),
    })

    const mutationMap = new Map(pendingMutations.map((m) => [m.idempotencyKey, m]))

    await db.withTransactionAsync(async () => {
      for (const result of pushResponse.results) {
        const mutation = mutationMap.get(result.idempotencyKey)
        if (!mutation) continue

        if (result.status === 'applied') {
          applied += 1
          await db.runAsync(
            'UPDATE sync_queue SET status = ? WHERE idempotencyKey = ?',
            'synced',
            result.idempotencyKey,
          )
          if (mutation.entityType === 'customer') {
            await db.runAsync(
              'UPDATE customers SET version = COALESCE(?, version), syncStatus = ? WHERE id = ?',
              result.serverVersion ?? null,
              'synced',
              mutation.entityId,
            )
          } else if (mutation.entityType === 'product') {
            await db.runAsync(
              'UPDATE products SET version = COALESCE(?, version), syncStatus = ? WHERE id = ?',
              result.serverVersion ?? null,
              'synced',
              mutation.entityId,
            )
          } else if (mutation.entityType === 'ledger') {
            await db.runAsync(
              'UPDATE ledger_entries SET syncStatus = ? WHERE id = ?',
              'synced',
              mutation.entityId,
            )
          }
        } else if (result.status === 'duplicate_ignored') {
          duplicates += 1
          await db.runAsync(
            'UPDATE sync_queue SET status = ? WHERE idempotencyKey = ?',
            'synced',
            result.idempotencyKey,
          )
          await db.runAsync(
            'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            newId(),
            'DUPLICATE_IGNORED',
            'sync',
            result.idempotencyKey,
            'Duplicate packet ignored by server',
            null,
            JSON.stringify({ idempotencyKey: result.idempotencyKey }),
            new Date().toISOString(),
            0,
          )
        } else if (result.status === 'conflict') {
          conflicts += 1
          const conflictData = {
            serverVersion: result.serverVersion ?? 1,
            serverSnapshot: result.serverSnapshot ?? {},
            localSnapshot: mutation.payload,
            reason: result.reason ?? 'Version mismatch',
          }
          await db.runAsync(
            'UPDATE sync_queue SET status = ?, conflictData = ? WHERE idempotencyKey = ?',
            'conflict',
            JSON.stringify(conflictData),
            result.idempotencyKey,
          )
          if (mutation.entityType === 'customer') {
            await db.runAsync(
              'UPDATE customers SET syncStatus = ? WHERE id = ?',
              'conflict',
              mutation.entityId,
            )
          } else if (mutation.entityType === 'product') {
            await db.runAsync(
              'UPDATE products SET syncStatus = ? WHERE id = ?',
              'conflict',
              mutation.entityId,
            )
          }
          await db.runAsync(
            'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            newId(),
            'CONFLICT_DETECTED',
            mutation.entityType,
            mutation.entityId,
            `Sync conflict on ${mutation.entityType}`,
            JSON.stringify(mutation.payload),
            JSON.stringify(result.serverSnapshot ?? {}),
            new Date().toISOString(),
            0,
          )
        }
      }

      for (const auditId of pushResponse.syncedAuditIds) {
        await db.runAsync('UPDATE audit_logs SET synced = 1 WHERE id = ?', auditId)
      }

      if (pendingMutations.length > 0) {
        await db.runAsync(
          'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          newId(),
          'SYNC_PUSH',
          'sync',
          'outbox',
          `Synced ${applied} mutation(s) to server`,
          null,
          JSON.stringify({ pushed: pendingMutations.length, applied, duplicates, conflicts }),
          new Date().toISOString(),
          0,
        )
      }
    })
  }

  const since = (await getAppMeta<string>('lastSyncAt')) || undefined
  const pulled = await syncPull(since)

  await db.withTransactionAsync(async () => {
    for (const remote of pulled.customers) {
      const local = await db.getFirstAsync<{ syncStatus: string }>(
        'SELECT syncStatus FROM customers WHERE id = ?',
        remote.id,
      )
      if (!local || (local.syncStatus !== 'pending' && local.syncStatus !== 'conflict')) {
        await db.runAsync(
          'INSERT OR REPLACE INTO customers (id, name, phone, balance, creditLimit, version, updatedAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          remote.id,
          remote.name,
          remote.phone,
          remote.balance,
          remote.creditLimit,
          remote.version,
          remote.updatedAt,
          'synced',
        )
      }
    }

    for (const remote of pulled.products) {
      const local = await db.getFirstAsync<{ syncStatus: string }>(
        'SELECT syncStatus FROM products WHERE id = ?',
        remote.id,
      )
      if (!local || (local.syncStatus !== 'pending' && local.syncStatus !== 'conflict')) {
        await db.runAsync(
          'INSERT OR REPLACE INTO products (id, name, sku, unit, price, stockQty, lowStockThreshold, version, updatedAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          remote.id,
          remote.name,
          remote.sku,
          remote.unit,
          remote.price,
          remote.stockQty,
          remote.lowStockThreshold,
          remote.version,
          remote.updatedAt,
          'synced',
        )
      }
    }

    for (const remote of pulled.ledgerEntries) {
      const local = await db.getFirstAsync<{ syncStatus: string }>(
        'SELECT syncStatus FROM ledger_entries WHERE id = ?',
        remote.id,
      )
      if (!local || (local.syncStatus !== 'pending' && local.syncStatus !== 'conflict')) {
        await db.runAsync(
          'INSERT OR REPLACE INTO ledger_entries (id, idempotencyKey, customerId, type, amount, items, note, createdAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          remote.id,
          remote.idempotencyKey,
          remote.customerId,
          remote.type,
          remote.amount,
          JSON.stringify(remote.items),
          remote.note,
          remote.createdAt,
          'synced',
        )
      }
    }

    for (const remote of pulled.auditLogs) {
      const local = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM audit_logs WHERE id = ?',
        remote.id,
      )
      if (!local) {
        await db.runAsync(
          'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          remote.id,
          remote.action,
          remote.entityType,
          remote.entityId,
          remote.summary,
          remote.before ? JSON.stringify(remote.before) : null,
          remote.after ? JSON.stringify(remote.after) : null,
          remote.timestamp,
          1,
        )
      }
    }
  })

  await setAppMeta('lastSyncAt', pulled.serverTime)
  notifyDbChange()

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

  const db = await getDb()
  await db.withTransactionAsync(async () => {
    if (mutation.entityType === 'customer') {
      const rec = response.record as unknown as Customer
      await db.runAsync(
        'INSERT OR REPLACE INTO customers (id, name, phone, balance, creditLimit, version, updatedAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        rec.id,
        rec.name,
        rec.phone,
        rec.balance,
        rec.creditLimit,
        response.serverVersion,
        rec.updatedAt || new Date().toISOString(),
        'synced',
      )
    } else {
      const rec = response.record as unknown as Product
      await db.runAsync(
        'INSERT OR REPLACE INTO products (id, name, sku, unit, price, stockQty, lowStockThreshold, version, updatedAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        rec.id,
        rec.name,
        rec.sku,
        rec.unit,
        rec.price,
        rec.stockQty,
        rec.lowStockThreshold,
        response.serverVersion,
        rec.updatedAt || new Date().toISOString(),
        'synced',
      )
    }

    await db.runAsync(
      'UPDATE sync_queue SET status = ?, conflictData = NULL WHERE idempotencyKey = ?',
      'synced',
      mutation.idempotencyKey,
    )

    await db.runAsync(
      'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'CONFLICT_RESOLVED',
      mutation.entityType,
      mutation.entityId,
      `Resolved ${mutation.entityType} conflict (${resolution})`,
      JSON.stringify(mutation.conflictData?.serverSnapshot ?? null),
      JSON.stringify(response.record),
      new Date().toISOString(),
      0,
    )
  })

  notifyDbChange()
}
