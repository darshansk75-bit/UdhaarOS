import Dexie, { type Table } from 'dexie'
import type {
  AppMeta,
  AuditLog,
  Customer,
  LedgerEntry,
  Product,
  SyncMutation,
} from '../types/contract'

export const DEXIE_SCHEMA = {
  customers: 'id, name, phone, syncStatus, updatedAt',
  products: 'id, name, sku, stockQty, syncStatus, updatedAt',
  ledgerEntries: 'id, idempotencyKey, customerId, type, createdAt, syncStatus',
  syncQueue: 'idempotencyKey, status, entityType, entityId, createdAt',
  auditLogs: 'id, action, entityType, entityId, timestamp, synced',
  appMeta: 'key',
} as const

class UdhaarDatabase extends Dexie {
  customers!: Table<Customer, string>
  products!: Table<Product, string>
  ledgerEntries!: Table<LedgerEntry, string>
  syncQueue!: Table<SyncMutation, string>
  auditLogs!: Table<AuditLog, string>
  appMeta!: Table<AppMeta, AppMeta['key']>

  constructor() {
    super('udhaar_os_db')
    this.version(1).stores(DEXIE_SCHEMA)
  }
}

export const db = new UdhaarDatabase()
