# Udhaar OS — Data & API Contract (`CONTRACT.md`)

Single source of truth for `client/` (Dexie IndexedDB + React TS) and `server/` (Express ESM + Mongoose). Every request/response key, DB field, and sync state must match this file exactly.

---

## 1. Environment Variables

### `server/.env.example`
```env
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/udhaar_os
JWT_SECRET=replace-with-32-char-random-string
CLIENT_ORIGIN=http://localhost:5173
```

### `client/.env.example`
```env
VITE_API_URL=http://localhost:5000/api
```

---

## 2. Global Conventions

* **IDs:** Client generates UUID v4 (`crypto.randomUUID()`) for all entity `id` fields and `idempotencyKey` fields. MongoDB stores this UUID in `clientId` (never expose or rely on Mongo `_id` in client sync payloads).
* **Timestamps:** ISO-8601 UTC strings (`new Date().toISOString()`).
* **Money:** Numbers in INR (`₹`), rounded to 2 decimal places (`Math.round(n * 100) / 100`).
* **Auth Header:** `Authorization: Bearer <jwt>` on all `/api/sync/*` routes.
* **Error Shape (all 4xx/5xx):**
```json
{
  "error": "Human-readable single-sentence message",
  "code": "VALIDATION_ERROR | UNAUTHORIZED | NOT_FOUND | INTERNAL_ERROR"
}
```

---

## 3. Client IndexedDB Schema (Dexie.js — `client/src/db/dexie.ts`)

### Dexie Store Definitions (`db.version(1).stores(...)`)
```ts
export const DEXIE_SCHEMA = {
  customers: 'id, name, phone, syncStatus, updatedAt',
  products: 'id, name, sku, stockQty, syncStatus, updatedAt',
  ledgerEntries: 'id, idempotencyKey, customerId, type, createdAt, syncStatus',
  syncQueue: 'idempotencyKey, status, entityType, entityId, createdAt',
  auditLogs: 'id, action, entityType, entityId, timestamp, synced',
  appMeta: 'key',
} as const;
```

### TypeScript Interfaces (`client/src/types/contract.ts`)
```ts
export type SyncStatus = 'synced' | 'pending' | 'conflict';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  balance: number;
  creditLimit: number;
  version: number;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  stockQty: number;
  lowStockThreshold: number;
  version: number;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface LedgerItem {
  productId: string;
  productName: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface LedgerEntry {
  id: string;
  idempotencyKey: string;
  customerId: string;
  type: 'CREDIT_SALE' | 'CASH_PAYMENT';
  amount: number;
  items: LedgerItem[];
  note: string;
  createdAt: string;
  syncStatus: SyncStatus;
}

export type MutationType =
  | 'CUSTOMER_UPSERT'
  | 'PRODUCT_UPSERT'
  | 'STOCK_ADJUST'
  | 'CREDIT_SALE'
  | 'CASH_PAYMENT';

export interface ConflictData {
  serverVersion: number;
  serverSnapshot: Record<string, unknown>;
  localSnapshot: Record<string, unknown>;
  reason: string;
}

export interface SyncMutation {
  idempotencyKey: string;
  entityType: 'customer' | 'product' | 'ledger';
  entityId: string;
  mutationType: MutationType;
  baseVersion: number;
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'pending' | 'synced' | 'conflict' | 'failed';
  conflictData?: ConflictData;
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
  | 'CONFLICT_RESOLVED';

export interface AuditLog {
  id: string;
  action: AuditAction;
  entityType: 'customer' | 'product' | 'ledger' | 'sync';
  entityId: string;
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  timestamp: string;
  synced: boolean;
}

export interface AppMeta {
  key: 'authToken' | 'merchantProfile' | 'pinHash' | 'maskPii' | 'lastSyncAt' | 'simulateOffline';
  value: unknown;
}
```

### Exact `SyncMutation.payload` Shapes by `mutationType`

| `mutationType` | `entityType` | `entityId` | `payload` Keys |
| :--- | :--- | :--- | :--- |
| `CUSTOMER_UPSERT` | `customer` | `customer.id` | `{ id, name, phone, creditLimit, balance? }` |
| `PRODUCT_UPSERT` | `product` | `product.id` | `{ id, name, sku, unit, price, stockQty, lowStockThreshold }` |
| `STOCK_ADJUST` | `product` | `product.id` | `{ productId, deltaQty, reason }` |
| `CREDIT_SALE` | `ledger` | `entry.id` | `{ id, customerId, amount, items: LedgerItem[], note, createdAt }` |
| `CASH_PAYMENT` | `ledger` | `entry.id` | `{ id, customerId, amount, note, createdAt }` |

---

## 4. Server MongoDB Schema (`server/src/models/`)

Every collection except `Merchant` includes `merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true }`.

### `Merchant`
| Field | Type | Constraints |
| :--- | :--- | :--- |
| `shopName` | String | required, trim |
| `email` | String | required, unique, lowercase |
| `passwordHash` | String | required |
| `upiId` | String | required, default `""` |
| `createdAt` | Date | default `Date.now` |

### `Customer`
* Compound unique index: `{ merchantId: 1, clientId: 1 }`
* Fields: `merchantId`, `clientId` (String), `name` (String), `phone` (String), `balance` (Number, default 0), `creditLimit` (Number, default 5000), `version` (Number, default 1), `updatedAt` (Date).

### `Product`
* Compound unique index: `{ merchantId: 1, clientId: 1 }`
* Fields: `merchantId`, `clientId` (String), `name` (String), `sku` (String), `unit` (String), `price` (Number), `stockQty` (Number), `lowStockThreshold` (Number, default 5), `version` (Number, default 1), `updatedAt` (Date).

### `LedgerEntry`
* Compound unique index: `{ merchantId: 1, idempotencyKey: 1 }`
* Fields: `merchantId`, `clientId` (String), `idempotencyKey` (String), `customerId` (String — matches `Customer.clientId`), `type` (`'CREDIT_SALE' | 'CASH_PAYMENT'`), `amount` (Number), `items` (`[{ productId, productName, qty, unitPrice, lineTotal }]`), `note` (String), `createdAt` (Date).

### `ProcessedMutation`
* Compound unique index: `{ merchantId: 1, idempotencyKey: 1 }`
* Fields: `merchantId`, `idempotencyKey` (String), `mutationType` (String), `resultStatus` (`'applied' | 'resolved'`), `processedAt` (Date, default `Date.now`).

### `AuditLog`
* Compound unique index: `{ merchantId: 1, clientId: 1 }`
* Fields: `merchantId`, `clientId` (String), `action` (String), `entityType` (String), `entityId` (String), `summary` (String), `before` (Mixed), `after` (Mixed), `timestamp` (Date).

---

## 5. REST API Endpoints (`server/src/routes/`)

### `GET /api/health`
* **Auth:** None
* **Response `200`:**
```json
{ "ok": true, "timestamp": "2026-12-12T12:00:00.000Z" }
```

### `POST /api/auth/register`
* **Auth:** None
* **Request:**
```json
{
  "shopName": "Shree Ganesh Kirana",
  "email": "merchant@example.com",
  "password": "password123",
  "upiId": "ganeshkirana@upi"
}
```
* **Response `201`:**
```json
{
  "token": "<jwt>",
  "merchant": {
    "id": "675a...",
    "shopName": "Shree Ganesh Kirana",
    "email": "merchant@example.com",
    "upiId": "ganeshkirana@upi"
  }
}
```

### `POST /api/auth/login`
* **Auth:** None
* **Request:** `{ "email": "merchant@example.com", "password": "password123" }`
* **Response `200`:** Same shape as `/api/auth/register`.

### `POST /api/sync/push`
* **Auth:** Bearer JWT
* **Request:**
```json
{
  "mutations": [
    {
      "idempotencyKey": "uuid-v4",
      "entityType": "ledger",
      "entityId": "uuid-v4",
      "mutationType": "CREDIT_SALE",
      "baseVersion": 1,
      "payload": {},
      "createdAt": "2026-12-12T12:05:00.000Z"
    }
  ],
  "auditLogs": [
    {
      "id": "uuid-v4",
      "action": "CREDIT_SALE",
      "entityType": "ledger",
      "entityId": "uuid-v4",
      "summary": "Credit sale ₹120 to Ramesh",
      "before": { "balance": 200 },
      "after": { "balance": 320 },
      "timestamp": "2026-12-12T12:05:00.000Z"
    }
  ]
}
```
* **Response `200`:**
```json
{
  "results": [
    {
      "idempotencyKey": "uuid-v4",
      "status": "applied",
      "serverVersion": 2
    },
    {
      "idempotencyKey": "uuid-v4-dup",
      "status": "duplicate_ignored"
    },
    {
      "idempotencyKey": "uuid-v4-conflict",
      "status": "conflict",
      "serverVersion": 4,
      "serverSnapshot": { "id": "...", "name": "Ramesh", "creditLimit": 8000, "version": 4 },
      "reason": "Version mismatch: client baseVersion 2 != server version 4"
    }
  ],
  "syncedAuditIds": ["uuid-v4"]
}
```

### `GET /api/sync/pull?since=<ISO-optional>`
* **Auth:** Bearer JWT
* **Response `200`:** Maps `clientId` back to `id` on all returned records.
```json
{
  "customers": [],
  "products": [],
  "ledgerEntries": [],
  "auditLogs": [],
  "serverTime": "2026-12-12T12:10:00.000Z"
}
```

### `POST /api/sync/resolve`
* **Auth:** Bearer JWT
* **Request:**
```json
{
  "idempotencyKey": "uuid-v4-conflict",
  "entityType": "customer",
  "entityId": "uuid-customer",
  "resolution": "KEEP_LOCAL",
  "resolvedPayload": { "name": "Ramesh", "phone": "9876543210", "creditLimit": 6000 },
  "serverVersion": 4
}
```
* **Behavior:**
  * `KEEP_LOCAL`: overwrites server record with `resolvedPayload`, increments `version` to `serverVersion + 1`, inserts `ProcessedMutation` (`resultStatus: 'resolved'`).
  * `KEEP_SERVER`: keeps server record untouched, inserts `ProcessedMutation` (`resultStatus: 'resolved'`).
* **Response `200`:**
```json
{
  "status": "resolved",
  "serverVersion": 5,
  "record": { "id": "uuid-customer", "version": 5 }
}
```

### `POST /api/sync/simulate-conflict`
* **Auth:** Bearer JWT
* **Request:**
```json
{
  "entityType": "customer",
  "entityId": "uuid-customer",
  "patch": { "creditLimit": 9999 }
}
```
* **Behavior:** Applies `patch` directly on MongoDB and increments `version` by 1 so the client's next offline edit with stale `baseVersion` deterministically triggers a `conflict`.
* **Response `200`:**
```json
{
  "status": "mutated_on_server",
  "serverVersion": 3,
  "serverSnapshot": { "id": "uuid-customer", "creditLimit": 9999, "version": 3 }
}
```

---

## 6. Deterministic Sync Rules (Strict Invariants)

1. **Idempotency Gate:** Every mutation in `/api/sync/push` checks `ProcessedMutation.findOne({ merchantId, idempotencyKey })` first. If present, skip all writes and return `status: 'duplicate_ignored'`.
2. **Additive Deltas (Never Conflict):**
   * `CREDIT_SALE`: Insert `LedgerEntry`, `$inc` `Customer.balance` by `+amount`, `$inc` each sold `Product.stockQty` by `-item.qty`, `$inc` touched `version` by `+1`.
   * `CASH_PAYMENT`: Insert `LedgerEntry`, `$inc` `Customer.balance` by `-amount`, `$inc` `Customer.version` by `+1`.
   * `STOCK_ADJUST`: `$inc` `Product.stockQty` by `deltaQty`, `$inc` `Product.version` by `+1`.
3. **Optimistic Locking (Mutable Edits):**
   * `CUSTOMER_UPSERT` / `PRODUCT_UPSERT`: If record does not exist on server (`baseVersion === 0`), create with `version: 1`. If record exists and `mutation.baseVersion !== serverRecord.version`, reject with `status: 'conflict'` and return `serverVersion` + `serverSnapshot`.
4. **Client Outbox Update:**
   * `applied` -> mark `syncQueue` item `synced`, update local record `version = serverVersion` and `syncStatus = 'synced'`.
   * `duplicate_ignored` -> mark `syncQueue` item `synced`, append `DUPLICATE_IGNORED` to local `auditLogs`.
   * `conflict` -> mark `syncQueue` item `conflict`, attach `conflictData`, set local record `syncStatus = 'conflict'`, append `CONFLICT_DETECTED` to local `auditLogs`.
5. **Audit Upsert:** `auditLogs` sent in `/api/sync/push` are bulk-upserted by `{ merchantId, clientId }` (duplicates ignored silently).