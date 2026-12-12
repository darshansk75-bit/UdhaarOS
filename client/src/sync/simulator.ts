import { db } from '../db/dexie'
import { simulateConflict, syncPush } from '../lib/api'
import { runSync } from './engine'
import type { SyncPushResultItem } from '../types/contract'

export async function toggleSimulateOffline(): Promise<boolean> {
  const current = await db.appMeta.get('simulateOffline')
  const nextValue = current?.value !== true
  await db.appMeta.put({ key: 'simulateOffline', value: nextValue })
  return nextValue
}

export async function replayLastSyncedPacket(): Promise<SyncPushResultItem> {
  const syncedItems = await db.syncQueue.where('status').equals('synced').sortBy('createdAt')
  const latest = syncedItems.at(-1)
  if (!latest) {
    throw new Error('No synced packet available to replay.')
  }

  const { status: _s, conflictData: _c, ...mutation } = latest
  const response = await syncPush({
    mutations: [mutation],
    auditLogs: [],
  })

  const result = response.results[0]
  if (!result) {
    throw new Error('Server did not return a replay result.')
  }

  await db.auditLogs.put({
    id: crypto.randomUUID(),
    action: 'DUPLICATE_IGNORED',
    entityType: 'sync',
    entityId: latest.idempotencyKey,
    summary: 'Replayed last synced packet (duplicate ignored)',
    before: null,
    after: { idempotencyKey: latest.idempotencyKey, status: result.status },
    timestamp: new Date().toISOString(),
    synced: false,
  })

  return result
}

export async function triggerDemoConflict(): Promise<void> {
  const syncedCustomer = await db.customers.where('syncStatus').equals('synced').first()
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

  await db.customers.update(syncedCustomer.id, {
    creditLimit: conflictingLimit,
    updatedAt: now,
    syncStatus: 'pending',
  })

  await db.syncQueue.put({
    idempotencyKey: crypto.randomUUID(),
    entityType: 'customer',
    entityId: syncedCustomer.id,
    mutationType: 'CUSTOMER_UPSERT',
    baseVersion: syncedCustomer.version,
    payload: {
      id: syncedCustomer.id,
      name: syncedCustomer.name,
      phone: syncedCustomer.phone,
      creditLimit: conflictingLimit,
      balance: syncedCustomer.balance,
    },
    createdAt: now,
    status: 'pending',
  })

  await runSync()
}
