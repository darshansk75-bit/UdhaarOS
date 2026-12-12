import Dexie, { type EntityTable } from 'dexie'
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

class UdhaarDB extends Dexie {
  customers!: EntityTable<Customer, 'id'>
  products!: EntityTable<Product, 'id'>
  ledgerEntries!: EntityTable<LedgerEntry, 'id'>
  syncQueue!: EntityTable<SyncMutation, 'idempotencyKey'>
  auditLogs!: EntityTable<AuditLog, 'id'>
  appMeta!: EntityTable<AppMeta, 'key'>

  constructor() {
    super('udhaar_os_db')
    this.version(1).stores(DEXIE_SCHEMA)
  }
}

export const db = new UdhaarDB()

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100
}
