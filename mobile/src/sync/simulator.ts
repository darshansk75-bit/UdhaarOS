import { getAppMeta, getDb, newId, notifyDbChange, setAppMeta } from '../db/sqlite'
import { simulateConflict, syncPush } from '../lib/api'
import { runSync } from './engine'
import type { Customer, SyncMutation, SyncPushResultItem } from '../types/contract'

export async function toggleSimulateOffline(): Promise<boolean> {
  const current = await getAppMeta<boolean>('simulateOffline')
  const nextValue = current !== true
  await setAppMeta('simulateOffline', nextValue)
  return nextValue
}

export async function replayLastSyncedPacket(): Promise<SyncPushResultItem> {
  const db = await getDb()
  const row = await db.getFirstAsync<Record<string, unknown>>(
    "SELECT * FROM sync_queue WHERE status = 'synced' ORDER BY createdAt DESC LIMIT 1",
  )
  if (!row) {
    throw new Error('No synced packet available to replay.')
  }

  const mutation: Omit<SyncMutation, 'status' | 'conflictData'> = {
    idempotencyKey: String(row.idempotencyKey),
    entityType: row.entityType as SyncMutation['entityType'],
    entityId: String(row.entityId),
    mutationType: row.mutationType as SyncMutation['mutationType'],
    baseVersion: Number(row.baseVersion),
    payload: JSON.parse(String(row.payload || '{}')) as Record<string, unknown>,
    createdAt: String(row.createdAt),
  }

  const response = await syncPush({
    mutations: [mutation],
    auditLogs: [],
  })

  const result = response.results[0]
  if (!result) {
    throw new Error('Server did not return a replay result.')
  }

  await db.runAsync(
    'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    newId(),
    'DUPLICATE_IGNORED',
    'sync',
    mutation.idempotencyKey,
    'Replayed last synced packet (duplicate ignored)',
    null,
    JSON.stringify({ idempotencyKey: mutation.idempotencyKey, status: result.status }),
    new Date().toISOString(),
    0,
  )
  notifyDbChange()

  return result
}

export async function triggerDemoConflict(): Promise<void> {
  const db = await getDb()
  const syncedCustomer = await db.getFirstAsync<Customer>(
    "SELECT * FROM customers WHERE syncStatus = 'synced' LIMIT 1",
  )
  if (!syncedCustomer) {
    throw new Error('Sync at least one customer first before injecting a conflict.')
  }

  await simulateConflict({
    entityType: 'customer',
    entityId: syncedCustomer.id,
    patch: { creditLimit: syncedCustomer.creditLimit + 500 },
  })

  const now = new Date().toISOString()
  const conflictingLimit = syncedCustomer.creditLimit + 250

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE customers SET creditLimit = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
      conflictingLimit,
      now,
      'pending',
      syncedCustomer.id,
    )

    await db.runAsync(
      'INSERT INTO sync_queue (idempotencyKey, entityType, entityId, mutationType, baseVersion, payload, createdAt, status, conflictData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'customer',
      syncedCustomer.id,
      'CUSTOMER_UPSERT',
      syncedCustomer.version,
      JSON.stringify({
        id: syncedCustomer.id,
        name: syncedCustomer.name,
        phone: syncedCustomer.phone,
        creditLimit: conflictingLimit,
        balance: syncedCustomer.balance,
      }),
      now,
      'pending',
      null,
    )
  })

  notifyDbChange()
  await runSync()
}
