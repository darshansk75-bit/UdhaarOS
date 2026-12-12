export type SyncStatus = 'synced' | 'pending' | 'conflict'

export interface Customer {
  id: string
  name: string
  phone: string
  balance: number
  creditLimit: number
  version: number
  updatedAt: string
  syncStatus: SyncStatus
}

export interface Product {
  id: string
  name: string
  sku: string
  unit: string
  price: number
  stockQty: number
  lowStockThreshold: number
  version: number
  updatedAt: string
  syncStatus: SyncStatus
}

export interface LedgerItem {
  productId: string
  productName: string
  qty: number
  unitPrice: number
  lineTotal: number
}

export interface LedgerEntry {
  id: string
  idempotencyKey: string
  customerId: string
  type: 'CREDIT_SALE' | 'CASH_PAYMENT'
  amount: number
  items: LedgerItem[]
  note: string
  createdAt: string
  syncStatus: SyncStatus
}

export type MutationType =
  | 'CUSTOMER_UPSERT'
  | 'PRODUCT_UPSERT'
  | 'STOCK_ADJUST'
  | 'CREDIT_SALE'
  | 'CASH_PAYMENT'

export interface ConflictData {
  serverVersion: number
  serverSnapshot: Record<string, unknown>
  localSnapshot: Record<string, unknown>
  reason: string
}

export interface SyncMutation {
  idempotencyKey: string
  entityType: 'customer' | 'product' | 'ledger'
  entityId: string
  mutationType: MutationType
  baseVersion: number
  payload: Record<string, unknown>
  createdAt: string
  status: 'pending' | 'synced' | 'conflict' | 'failed'
  conflictData?: ConflictData
}

export type AuditAction =
  | 'CREDIT_SALE'
  | 'CASH_PAYMENT'
  | 'STOCK_ADJUST'
  | 'CUSTOMER_EDIT'
  | 'PRODUCT_EDIT'
  | 'SYNC_PUSH'
  | 'DUPLICATE_IGNORED'
  | 'CONFLICT_DETECTED'
  | 'CONFLICT_RESOLVED'

export interface AuditLog {
  id: string
  action: AuditAction
  entityType: 'customer' | 'product' | 'ledger' | 'sync'
  entityId: string
  summary: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  timestamp: string
  synced: boolean
}

export interface AppMeta {
  key: 'authToken' | 'merchantProfile' | 'pinHash' | 'maskPii' | 'lastSyncAt' | 'simulateOffline'
  value: unknown
}

export interface SyncPushRequest {
  mutations: Array<Omit<SyncMutation, 'status' | 'conflictData'>>
  auditLogs: Array<Omit<AuditLog, 'synced'>>
}

export interface SyncPushResultItem {
  idempotencyKey: string
  status: 'applied' | 'duplicate_ignored' | 'conflict'
  serverVersion?: number
  serverSnapshot?: Record<string, unknown>
  reason?: string
}

export interface SyncPushResponse {
  results: SyncPushResultItem[]
  syncedAuditIds: string[]
}

export interface SyncPullResponse {
  customers: Customer[]
  products: Product[]
  ledgerEntries: LedgerEntry[]
  auditLogs: AuditLog[]
  serverTime: string
}

export interface ResolveConflictRequest {
  idempotencyKey: string
  entityType: 'customer' | 'product'
  entityId: string
  resolution: 'KEEP_LOCAL' | 'KEEP_SERVER'
  resolvedPayload: Record<string, unknown>
  serverVersion: number
}

export interface ResolveConflictResponse {
  status: 'resolved'
  serverVersion: number
  record: { id: string; version: number }
}

export interface SimulateConflictRequest {
  entityType: 'customer' | 'product'
  entityId: string
  patch: Record<string, unknown>
}

export interface SimulateConflictResponse {
  status: 'mutated_on_server'
  serverVersion: number
  serverSnapshot: Record<string, unknown>
}
