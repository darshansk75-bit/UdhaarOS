# Udhaar OS — Product Requirements Document (`PRD.md`)

## Overview
- **Product:** Udhaar OS — Offline-First Merchant Credit Ledger & Inventory PWA (PS05)
- **Goal:** Enable neighborhood merchants to record credit sales (*udhaar*), cash payments, and inventory updates with zero internet connectivity, reconcile queued mutations deterministically with MongoDB on reconnection without duplicates, resolve conflicts cleanly, and generate itemized payment reminders.
- **Stack (₹0 Budget):**
  - `client/`: React + Vite + TypeScript + Tailwind CSS v4 + `vite-plugin-pwa` (Workbox) + Dexie.js (IndexedDB) + `react-router-dom` + `lucide-react` + `qrcode.react`
  - `server/`: Node.js (ESM JS) + Express + Mongoose + Zod + `bcryptjs` + `jsonwebtoken`
  - Hosting: MongoDB Atlas M0, Vercel (client HTTPS + Serverless Functions), Local Laptop Server (`localhost:5000`) for zero-latency judging
- **Single Source of Truth:** All data models, IndexedDB stores, and REST payloads must strictly follow `CONTRACT.md`.
- **Visual System (`intentional-ui`):** Matte paper `#F7F6F2` background, `#FFFFFF` cards, `#141413` ink text, `#E5E2DA` `1px` borders, `#D9480F` terracotta accent, `Inter` UI font + `JetBrains Mono` (`tabular-nums`) for all rupee amounts, quantities, and timestamps. Zero gradients, zero drop-shadow bloat.

---

## Phase 1: Scaffold, PWA Offline Shell & Backend Health (Hours 0–2)

**Active Antigravity Skill:** `pragmatic-code`

### 1.1 Objectives
- Lock shared TypeScript contracts in `client/` matching `CONTRACT.md`.
- Configure `vite-plugin-pwa` so the entire React app shell precaches and boots cleanly in Airplane Mode after a full browser tab close/reopen.
- Stand up the Express + Mongoose backend with CORS, JSON parsing, error middleware, and `GET /api/health`.

### 1.2 Exact Files to Create / Edit

**Client (`client/`):**
1. `client/.env.example` & `client/.env` — Set `VITE_API_URL=http://localhost:5000/api`.
2. `client/index.html` — Set `<title>Udhaar OS</title>`, theme-color `#141413`, and load `Inter` + `JetBrains Mono` from Google Fonts with `display=swap` (graceful system fallback offline).
3. `client/src/index.css` — `@import "tailwindcss";` plus `@theme` tokens for `--color-paper: #F7F6F2`, `--color-ink: #141413`, `--color-border: #E5E2DA`, `--color-accent: #D9480F`, and font families (`font-sans`, `font-mono`).
4. `client/vite.config.ts` — Configure `react()`, `tailwindcss()`, and `VitePWA`:
   - `registerType: 'autoUpdate'`
   - `workbox.globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}']`
   - `workbox.navigateFallback: '/index.html'`
   - `manifest`: `name: 'Udhaar OS'`, `short_name: 'Udhaar OS'`, `display: 'standalone'`, `theme_color: '#141413'`, `background_color: '#F7F6F2'`.
5. `client/src/types/contract.ts` — Copy all TypeScript interfaces (`SyncStatus`, `Customer`, `Product`, `LedgerItem`, `LedgerEntry`, `MutationType`, `ConflictData`, `SyncMutation`, `AuditAction`, `AuditLog`, `AppMeta`) verbatim from `CONTRACT.md`.
6. `client/src/lib/api.ts` — Minimal `fetch` wrapper reading `VITE_API_URL`, attaching `Authorization: Bearer <token>` from local storage/IndexedDB when present, respecting the `simulateOffline` flag (throws `OfflineError` immediately if toggled on), and normalizing error responses to `{ error, code }`.
7. `client/src/App.tsx` — Minimal router shell (`BrowserRouter`) with placeholder routes (`/`, `/customers`, `/customers/:id`, `/inventory`, `/audit`, `/settings`) and a temporary health-check ping button.

**Server (`server/`):**
1. `server/.env.example` & `server/.env` — `PORT=5000`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN=http://localhost:5173`.
2. `server/src/routes/health.js` — `GET /api/health` returning `{ ok: true, timestamp: new Date().toISOString() }`.
3. `server/src/server.js` — Load `dotenv/config`, connect to MongoDB via `mongoose.connect(process.env.MONGODB_URI)`, configure `cors({ origin: process.env.CLIENT_ORIGIN })`, `express.json({ limit: '2mb' })`, mount `/api/health`, add a global error handler returning `{ error, code }`, and listen on `PORT`.

### 1.3 Verification Gate (Must Pass Before Phase 2)
- [ ] `cd server && npm run dev` connects to MongoDB Atlas M0 and `GET http://localhost:5000/api/health` returns `200 OK` with `{ ok: true, timestamp }`.
- [ ] `cd client && npm run build` completes with zero TypeScript errors and generates `dist/sw.js` + `dist/manifest.webmanifest`.
- [ ] `cd client && npm run preview` opens the app; in Chrome DevTools -> Application -> Service Workers, the SW is `activated and is running`.
- [ ] Enable **Offline** in DevTools Network tab, hard-close the tab, reopen `http://localhost:4173` — the app renders instantaneously with zero network errors.
````[cite: 1, 2]




---

## Phase 2: Local-First Dexie Core, Atomic Billing & Audit Trail (Hours 2–6)

**Active Antigravity Skill:** `pragmatic-code`

### 2.1 Objectives
- Implement the embedded IndexedDB layer with Dexie.js matching `CONTRACT.md` verbatim.
- Guarantee **atomic local-first writes**: every sale, payment, stock adjustment, or profile edit updates local state, enqueues a deterministic `SyncMutation` (with UUID `idempotencyKey` and `baseVersion`), and appends an immutable `AuditLog` with `before`/`after` snapshots inside a single Dexie transaction.
- Build reactive `useLiveQuery` hooks for real-time balances, low-stock alerts, and daily/monthly cashflow summaries.
- Add the 1-click **Load Sample Kirana Store** seeder for instant demo/testing.

### 2.2 Exact Files to Create

1. `client/src/db/dexie.ts`
   - Subclass `Dexie` as `UdhaarDB` with typed `EntityTable` properties: `customers`, `products`, `ledgerEntries`, `syncQueue`, `auditLogs`, `appMeta`.
   - Call `this.version(1).stores(DEXIE_SCHEMA)` matching `CONTRACT.md` Section 3.
   - Export singleton `db` and helper `roundMoney(n: number): number` (`Math.round(n * 100) / 100`).

2. `client/src/db/mutations.ts`
   - All functions execute inside `db.transaction('rw', [db.customers, db.products, db.ledgerEntries, db.syncQueue, db.auditLogs], async () => { ... })` so partial writes can never occur.
   - **Optimistic Lock Invariant:** Never increment `entity.version` locally on edit. Store the current server-known `existing.version` as `baseVersion` in `syncQueue` (use `0` for brand-new records). Only the sync engine updates `version` from `serverVersion`.
   - Export these 5 functions:
     - `upsertCustomer(input: { id?: string; name: string; phone: string; creditLimit: number })`: Creates (`version: 0`, `balance: 0`) or updates existing customer, sets `syncStatus: 'pending'`, queues `CUSTOMER_UPSERT`, logs `CUSTOMER_EDIT` with `before`/`after`.
     - `upsertProduct(input: { id?: string; name: string; sku: string; unit: string; price: number; stockQty: number; lowStockThreshold: number })`: Creates (`version: 0`) or updates existing product, sets `syncStatus: 'pending'`, queues `PRODUCT_UPSERT`, logs `PRODUCT_EDIT` with `before`/`after`.
     - `adjustStock(productId: string, deltaQty: number, reason: string)`: Validates product exists and `product.stockQty + deltaQty >= 0`, updates `stockQty`, sets `syncStatus: 'pending'`, queues `STOCK_ADJUST`, logs `STOCK_ADJUST` with `before: { stockQty }` and `after: { stockQty }`.
     - `recordCreditSale(input: { customerId: string; items: { productId: string; qty: number }[]; note?: string })`:
       - Validates `items.length > 0`, every `qty > 0`, and every product has `stockQty >= qty`.
       - Computes `lineTotal = roundMoney(qty * product.price)` and `amount = roundMoney(sum)`.
       - Inserts `LedgerEntry` (`type: 'CREDIT_SALE'`, shared `idempotencyKey`).
       - Increments `customer.balance` by `+amount` and marks `syncStatus: 'pending'`.
       - Decrements each product's `stockQty` by `-qty` and marks `syncStatus: 'pending'`.
       - Pushes `CREDIT_SALE` into `syncQueue`.
       - Appends `CREDIT_SALE` into `auditLogs` with `before` (customer balance + each affected product's `stockQty`) and `after` snapshots.
     - `recordCashPayment(input: { customerId: string; amount: number; note?: string })`:
       - Validates `amount > 0`.
       - Inserts `LedgerEntry` (`type: 'CASH_PAYMENT'`, `items: []`, shared `idempotencyKey`).
       - Decrements `customer.balance` by `-roundMoney(amount)` and marks `syncStatus: 'pending'`.
       - Pushes `CASH_PAYMENT` into `syncQueue`.
       - Appends `CASH_PAYMENT` into `auditLogs` with `before: { balance }` and `after: { balance }`.

3. `client/src/db/queries.ts`
   - Reactive `useLiveQuery` hooks (zero manual state syncing):
     - `useDashboardStats()` — Returns `{ totalReceivable, todayCredit, todayCash, monthCredit, monthCash, lowStockProducts, pendingSyncCount, conflictCount }`.
     - `useCustomers(search: string)` — Filters by name or phone, sorted by highest `balance` descending.
     - `useCustomerDetail(customerId: string)` — Returns `{ customer, entries }` sorted by `createdAt` descending.
     - `useProducts(search: string, lowStockOnly: boolean)` — Filters by name/SKU and `stockQty <= lowStockThreshold`.
     - `useAuditLogs(actionFilter: AuditAction | 'ALL')` — Sorted by `timestamp` descending.

4. `client/src/db/seed.ts`
   - `seedSampleKiranaStore()`: Clears existing tables in a single transaction and populates:
     - **6 Customers** (Hubballi/local names, realistic phone numbers, credit limits ₹2,000–₹10,000).
     - **10 Kirana Products** (Sona Masoori Rice, Toor Dal, Sunflower Oil, Sugar, Tea Powder, Wheat Atta, Salt, Biscuits, Soap, Detergent) — with **2 products intentionally at or below `lowStockThreshold`** so low-stock alerts trigger immediately.
     - **8 Historical Ledger Entries** (mix of `CREDIT_SALE` and `CASH_PAYMENT` spanning today and earlier this month so both Daily and Monthly cashflow summaries render live figures).
     - Matching `syncQueue` items (`status: 'pending'`) and `auditLogs` entries so judges can immediately test syncing seeded records.
   - `clearLocalDatabase()`: Wipes all operational tables (`customers`, `products`, `ledgerEntries`, `syncQueue`, `auditLogs`) while preserving `appMeta` auth/PIN keys.

### 2.3 Verification Gate (Must Pass Before Phase 3)
- [ ] Trigger `seedSampleKiranaStore()` from a temporary dev button on `/` and inspect Chrome DevTools -> Application -> IndexedDB -> `UdhaarDB`: all 5 tables are populated with matching counts.
- [ ] Call `recordCreditSale` for 2 units of a ₹60 product: verify in one shot that `customer.balance` increased by `+120`, `product.stockQty` decreased by `-2`, `syncQueue` gained 1 `pending` mutation with a UUID `idempotencyKey`, and `auditLogs` recorded exact `before` and `after` values.
- [ ] Attempt a sale where `qty > product.stockQty`: verify the transaction rejects cleanly and leaves both `customer.balance` and `product.stockQty` untouched.
- [ ] Turn on **Offline** in DevTools, hard-close and reopen the browser tab: verify all seeded and newly created records remain intact in `UdhaarDB`.




---

## Phase 3: Core UI, AppShell, Quick Billing, Customers & Inventory (Hours 6–10)

**Active Antigravity Skill:** `intentional-ui`

### 3.1 Objectives
- Build the mobile-first, hardware-counter UI shell (bottom tab bar on mobile, slim left rail on desktop, persistent top status bar with live Online/Offline/Pending Sync indicator).
- Deliver the **3-tap Quick Bill** flow (credit sale with automatic stock deduction + cash payment) accessible from any screen via a primary floating/header action.
- Build full CRUD views for **Dashboard**, **Customers** (plus individual Khata Ledger view), and **Inventory** (with configurable low-stock alerts and quick stock adjustment).
- Enforce `intentional-ui` visual discipline: `#F7F6F2` paper surface, `#FFFFFF` cards, `1px` `#E5E2DA` borders, `#D9480F` accent, `JetBrains Mono` (`tabular-nums`) for every ₹ figure and stock count, and real empty/error states.

### 3.2 Exact Files to Create / Edit

**Shared Shell & Helpers:**
1. `client/src/lib/format.ts`
   - `formatINR(amount: number): string` — Formats `₹1,250.00` using `en-IN` locale.
   - `maskPhone(phone: string, shouldMask: boolean): string` — Returns `******4321` when PII masking is active.
   - `formatTime(iso: string): string` — Compact readable timestamp (`12 Dec, 02:15 PM`).
2. `client/src/components/SyncBadge.tsx`
   - Displays current network state (`Online` / `Offline` / `Sim-Offline`), pending outbox count (`3 pending`), and conflict alert badge (`1 conflict` in crimson) using `useDashboardStats()`.
   - Includes a manual **Sync Now** button (wired to a stub in Phase 3, connected to the live engine in Phase 5).
3. `client/src/components/AppShell.tsx`
   - Top bar: **Udhaar OS** wordmark, `SyncBadge`, and primary **+ Quick Bill** button (`#D9480F`).
   - Navigation: 5 routes — `Dashboard` (`/`), `Customers` (`/customers`), `Inventory` (`/inventory`), `Audit` (`/audit`), `Settings` (`/settings`).
   - Mobile (`< md`): fixed bottom navigation bar with large tap targets (`min-h-14`). Desktop (`>= md`): fixed `220px` left sidebar.
   - Semantic `<nav>` and `<main>` landmarks with visible `:focus-visible` outlines.

**Quick Billing Modal (`client/src/features/billing/`):**
4. `client/src/features/billing/QuickBillModal.tsx`
   - Two crisp segmented tabs: **Credit Sale (Udhaar)** and **Cash Payment**.
   - **Credit Sale tab:**
     - Select Customer dropdown (searchable or quick list; pre-selected if opened from a Customer Detail page).
     - Add Line Items: select product (shows live `stockQty` and `unitPrice` in monospace), stepper/input for `qty`, prevent exceeding `stockQty` with inline validation error.
     - Displays itemized subtotal + running customer balance preview (`Before -> After` in `JetBrains Mono`).
     - Optional note input + slot/hook for Voice Entry pre-fill (connected in Phase 6).
     - Submit calls `recordCreditSale()` from `db/mutations.ts` and closes modal with confirmation toast.
   - **Cash Payment tab:**
     - Select Customer (displays current due balance), enter cash amount (with 1-tap `Full Due` fill button), optional note.
     - Submit calls `recordCashPayment()` from `db/mutations.ts`.

**Core Pages (`client/src/pages/`):**
5. `client/src/pages/Dashboard.tsx`
   - Asymmetric editorial KPI strip (monospace numbers):
     - **Total Receivable (Udhaar)** (primary anchor metric).
     - **Today's Summary:** Credit Issued vs. Cash Collected.
     - **This Month:** Credit Issued vs. Cash Collected + Net Cashflow ratio bar.
   - **Low-Stock Alert Panel:** Lists every product where `stockQty <= lowStockThreshold` with a 1-tap `+ Restock` button that calls `adjustStock()`.
   - **Top Overdue Customers:** Top 5 customers by balance with quick links to their khata.
   - **Empty State:** If database is empty, show a clear callout with a 1-click **Load Sample Kirana Store** button (`seedSampleKiranaStore()`).
6. `client/src/pages/Customers.tsx`
   - Search bar (name/phone) + **+ Add Customer** inline drawer/modal (`upsertCustomer`).
   - Clean list/table showing Customer Name, Phone (respects PII mask), Balance (`₹` monospace, terracotta if > 0, emerald if 0), Credit Limit utilization bar, and Sync Status dot (`synced` / `pending` / `conflict`).
7. `client/src/pages/CustomerDetail.tsx`
   - Header with customer name, masked/unmasked phone, current balance, credit limit, **Edit Customer** button, **+ Bill / Payment** button (pre-selects customer), and **Send Reminder** button (wired to full UPI reminder modal in Phase 6).
   - Chronological ledger timeline of `CREDIT_SALE` (expandable itemized product breakdown) and `CASH_PAYMENT` entries with timestamps and sync badges.
8. `client/src/pages/Inventory.tsx`
   - Search bar + **Low Stock Only** filter toggle + **+ Add Product** drawer/modal (`upsertProduct`).
   - Product list/table showing Name, SKU, Unit Price, Stock Qty (highlighted amber/crimson when `<= lowStockThreshold`), and inline `+1 / -1 / Custom Adjust` stock action (`adjustStock`).
   - Edit Product drawer allows updating price, name, or `lowStockThreshold`.
9. `client/src/App.tsx`
   - Wrap all routes inside `AppShell`, wire `QuickBillModal` state globally (triggerable from header or Customer Detail), and remove the temporary Phase 1 health-check placeholder.

### 3.3 Verification Gate (Must Pass Before Phase 4)
- [ ] `cd client && npm run build` passes with zero TypeScript or CSS warnings.
- [ ] Click **Load Sample Kirana Store** on Dashboard: KPI totals, low-stock alerts (2 items), 6 customers, and 10 products render immediately with `tabular-nums` alignment.
- [ ] Complete a **Credit Sale** via Quick Bill in under 3 taps: confirm customer balance increases, product stock decreases, low-stock alert updates if threshold crossed, and `SyncBadge` pending count increments by 1.
- [ ] Record a **Cash Payment** from Customer Detail: confirm balance decreases and ledger timeline updates live.
- [ ] Resize viewport to `375px` mobile width: verify zero horizontal overflow, bottom navigation bar is fixed and tappable, and modals fit cleanly on screen.


---

## Phase 4: Express + MongoDB Backend, JWT Auth & Deterministic Sync Engine (Hours 10–14)

**Active Antigravity Skill:** `pragmatic-code`

### 4.1 Objectives
- Implement all 6 Mongoose models with strict `merchantId` tenant isolation and compound unique indexes matching `CONTRACT.md` Section 4.
- Build JWT authentication (`/api/auth/register`, `/api/auth/login`) with `bcryptjs` password hashing and Zod payload validation.
- Build the deterministic sync engine (`/api/sync/push`, `/api/sync/pull`, `/api/sync/resolve`, `/api/sync/simulate-conflict`) enforcing idempotency, atomic `$inc` deltas, and optimistic version locking.  ### 4.2 Exact Files to Create / Edit  **Mongoose Models (`server/src/models/`):** 1. `server/src/models/Merchant.js` — `shopName`, `email` (unique, lowercase), `passwordHash`, `upiId`, `createdAt`. 2. `server/src/models/Customer.js` — `merchantId`, `clientId`, `name`, `phone`, `balance` (default 0), `creditLimit` (default 5000), `version` (default 1), `updatedAt`. Compound unique index: `{ merchantId: 1, clientId: 1 }`. 3. `server/src/models/Product.js` — `merchantId`, `clientId`, `name`, `sku`, `unit`, `price`, `stockQty`, `lowStockThreshold` (default 5), `version` (default 1), `updatedAt`. Compound unique index: `{ merchantId: 1, clientId: 1 }`. 4. `server/src/models/LedgerEntry.js` — `merchantId`, `clientId`, `idempotencyKey`, `customerId`, `type` (`CREDIT_SALE` \vert{} `CASH_PAYMENT`), `amount`, `items` array, `note`, `createdAt`. Compound unique index: `{ merchantId: 1, idempotencyKey: 1 }`. 5. `server/src/models/ProcessedMutation.js` — `merchantId`, `idempotencyKey`, `mutationType`, `resultStatus` (`applied` \vert{} `resolved`), `processedAt`. Compound unique index: `{ merchantId: 1, idempotencyKey: 1 }`. 6. `server/src/models/AuditLog.js` — `merchantId`, `clientId`, `action`, `entityType`, `entityId`, `summary`, `before` (Mixed), `after` (Mixed), `timestamp`. Compound unique index: `{ merchantId: 1, clientId: 1 }`.  **Middleware (`server/src/middleware/`):** 7. `server/src/middleware/auth.js` - Reads `Authorization: Bearer <token>`, verifies with `JWT_SECRET`, attaches `req.merchantId = decoded.merchantId`. - Returns `401` `{ error: 'Authentication required.', code: 'UNAUTHORIZED' }` on missing or invalid tokens.  **Routes (`server/src/routes/`):** 8. `server/src/routes/auth.js` - `POST /api/auth/register`: Validate `{ shopName, email, password, upiId }` with Zod, hash password with `bcryptjs` (10 rounds), create `Merchant`, sign 7-day JWT, return `201` `{ token, merchant }`. - `POST /api/auth/login`: Validate `{ email, password }`, verify hash, return `200` `{ token, merchant }`.  9. `server/src/routes/sync.js` (All routes protected by `auth` middleware) - `POST /api/sync/push`: - Validate `{ mutations, auditLogs }` with Zod. - Process `mutations` sequentially in `createdAt` order: 1. **Idempotency Gate:** Query `ProcessedMutation.findOne({ merchantId, idempotencyKey })`. If found, push `{ idempotencyKey, status: 'duplicate_ignored' }` and continue without touching any collection. 2. **`CUSTOMER_UPSERT` / `PRODUCT_UPSERT` (Optimistic Lock):** - Find existing doc by `{ merchantId, clientId: entityId }`. - If not found (`baseVersion === 0`): create with `version: 1`. - If found and `mutation.baseVersion !== existing.version`: push `{ idempotencyKey, status: 'conflict', serverVersion: existing.version, serverSnapshot: toClientShape(existing), reason }` and do NOT write to `ProcessedMutation`. - If versions match: apply fields, increment `version` by 1, save `ProcessedMutation`, push `{ idempotencyKey, status: 'applied', serverVersion: updated.version }`. 3. **`CREDIT_SALE` (Additive Delta):** - Insert `LedgerEntry`. - `Customer.findOneAndUpdate({ merchantId, clientId: payload.customerId }, { $inc: { balance: payload.amount, version: 1 }, $set: { updatedAt: new Date() } }, { new: true })`. - For each item in `payload.items`: `Product.updateOne({ merchantId, clientId: item.productId }, { $inc: { stockQty: -item.qty, version: 1 }, $set: { updatedAt: new Date() } })`. - Insert `ProcessedMutation`, push `{ idempotencyKey, status: 'applied', serverVersion: customer.version }`. 4. **`CASH_PAYMENT` (Additive Delta):** - Insert `LedgerEntry`. - `Customer.findOneAndUpdate({ merchantId, clientId: payload.customerId }, { $inc: { balance: -payload.amount, version: 1 }, $set: { updatedAt: new Date() } }, { new: true })`. - Insert `ProcessedMutation`, push `{ idempotencyKey, status: 'applied', serverVersion: customer.version }`. 5. **`STOCK_ADJUST` (Additive Delta):** - `Product.findOneAndUpdate({ merchantId, clientId: payload.productId }, { $inc: { stockQty: payload.deltaQty, version: 1 }, $set: { updatedAt: new Date() } }, { new: true })`. - Insert `ProcessedMutation`, push `{ idempotencyKey, status: 'applied', serverVersion: product.version }`. - **Audit Upsert:** Bulk-upsert incoming `auditLogs` via `AuditLog.bulkWrite` (`updateOne` with `$setOnInsert` on `{ merchantId, clientId: log.id }`, `upsert: true`) and return `syncedAuditIds`.
   - `GET /api/sync/pull`:
     - Optional `?since=<ISO>` filter on `updatedAt` / `createdAt` / `timestamp`.
     - Query all 4 collections scoped strictly to `req.merchantId`, map `clientId` -> `id` (strip `_id`, `__v`, `merchantId`), and return `{ customers, products, ledgerEntries, auditLogs, serverTime }`.
   - `POST /api/sync/resolve`:
     - Validate `{ idempotencyKey, entityType, entityId, resolution, resolvedPayload, serverVersion }`.
     - If `KEEP_LOCAL`: update target `Customer` or `Product` with `resolvedPayload`, set `version: serverVersion + 1`, `updatedAt: new Date()`.
     - If `KEEP_SERVER`: fetch current server record unchanged.
     - Upsert `ProcessedMutation` (`resultStatus: 'resolved'`) so the conflicting key never replays.
     - Return `{ status: 'resolved', serverVersion: record.version, record: toClientShape(record) }`.
   - `POST /api/sync/simulate-conflict`:
     - Validate `{ entityType, entityId, patch }`.
     - Apply `$set: { ...patch, updatedAt: new Date() }` and `$inc: { version: 1 }` on the target `Customer` or `Product` scoped to `req.merchantId`.
     - Return `{ status: 'mutated_on_server', serverVersion: updated.version, serverSnapshot: toClientShape(updated) }`.

10. `server/src/server.js`
    - Mount `app.use('/api/auth', authRoutes)` and `app.use('/api/sync', syncRoutes)`.

### 4.3 Verification Gate (Must Pass Before Phase 5)
- [ ] `POST /api/auth/register` creates a merchant and returns a valid JWT; calling `/api/sync/pull` without the token returns `401 UNAUTHORIZED`.
- [ ] `POST /api/sync/push` with a `CUSTOMER_UPSERT` (`baseVersion: 0`) followed by a `CREDIT_SALE` returns `status: 'applied'` and updates MongoDB balance and stock.
- [ ] **Idempotency Test:** Re-send the exact same `CREDIT_SALE` payload with the same `idempotencyKey` to `/api/sync/push` -> verify response is `status: 'duplicate_ignored'` and MongoDB balance/stock did NOT change a second time.
- [ ] **Conflict Test:** Call `POST /api/sync/simulate-conflict` on the customer, then push a `CUSTOMER_UPSERT` with the old `baseVersion` -> verify response is `status: 'conflict'` containing `serverVersion` and `serverSnapshot`.
- [ ] Call `POST /api/sync/resolve` with `KEEP_LOCAL` -> verify `serverVersion` increments and `GET /api/sync/pull` reflects the resolved record.




---

## Phase 5: Client Sync Engine, Conflict Resolution Drawer & Audit Trail UI (Hours 14–17)

**Active Antigravity Skills:**
- Part A (Auth Store & Sync Engine): `pragmatic-code`
- Part B (Conflict Drawer, Auth Modal & Audit Trail UI): `intentional-ui`

### 5.1 Objectives
- Wire lightweight Merchant Auth (Register/Login) so the client persists JWT credentials in `appMeta` while remaining 100% usable offline after sign-in.
- Implement the deterministic client sync engine (`push` outbox -> handle `applied` / `duplicate_ignored` / `conflict` -> `pull` server updates) with a single-flight lock to prevent race conditions.
- Auto-trigger sync when browser connectivity returns (`window` `online` event) and via the manual **Sync Now** button in `SyncBadge`.
- Build the **Conflict Resolution Drawer** (side-by-side Local vs. Server diff with `Keep Local` / `Keep Server`) and the filterable **Audit Trail** page (`/audit`) showing `before`/`after` snapshots offline and online.

### 5.2 Exact Files to Create / Edit

**Part A — Sync Engine & Auth (`pragmatic-code`):**
1. `client/src/features/auth/authStore.ts`
   - Exports `getAuthSession()`, `saveAuthSession(token, merchant)`, and `clearAuthSession()`.
   - Persists `authToken` and `merchantProfile` in Dexie `appMeta` (and mirrors `authToken` in `localStorage` so `lib/api.ts` reads it synchronously).
2. `client/src/sync/engine.ts`
   - Module-level single-flight guard (`let activeSync: Promise<SyncSummary> | null = null`) so simultaneous `online` + manual clicks never double-fire.
   - `runSync(): Promise<SyncSummary>`:
     1. Abort cleanly if `!navigator.onLine`, `simulateOffline === true` in `appMeta`, or no `authToken`.
     2. Read all `syncQueue` items where `status === 'pending'` sorted by `createdAt` ascending, and all `auditLogs` where `synced === false`.
     3. If either list is non-empty, call `POST /api/sync/push` with `{ mutations, auditLogs }`.
     4. Apply server `results` inside one Dexie `rw` transaction:
        - `applied`: set `syncQueue` status to `'synced'`; update target `customers`/`products` `version = result.serverVersion` and `syncStatus = 'synced'` (and `ledgerEntries` `syncStatus = 'synced'`).
        - `duplicate_ignored`: set `syncQueue` status to `'synced'`; append `DUPLICATE_IGNORED` entry to `auditLogs` (`summary: "Duplicate packet ignored by server"`, `after: { idempotencyKey }`).
        - `conflict`: set `syncQueue` status to `'conflict'` and attach `conflictData` (`serverVersion`, `serverSnapshot`, `localSnapshot: mutation.payload`, `reason`); set target record `syncStatus = 'conflict'`; append `CONFLICT_DETECTED` to `auditLogs` (`before: localSnapshot`, `after: serverSnapshot`).
        - Mark all IDs in `syncedAuditIds` as `synced: true`.
        - If at least one mutation synced, append a `SYNC_PUSH` summary entry to `auditLogs`.
     5. Call `GET /api/sync/pull` (passing `?since=<lastSyncAt>` if available) and merge returned `customers`, `products`, `ledgerEntries`, and `auditLogs` into Dexie—**never overwriting** a local record whose `syncStatus` is `'pending'` or `'conflict'`.
     6. Update `lastSyncAt` in `appMeta`.
   - `resolveConflict(mutation: SyncMutation, resolution: 'KEEP_LOCAL' | 'KEEP_SERVER')`:
     - Calls `POST /api/sync/resolve` with `{ idempotencyKey, entityType, entityId, resolution, resolvedPayload: mutation.payload, serverVersion: mutation.conflictData.serverVersion }`.
     - Inside a Dexie `rw` transaction: updates the local `customer` or `product` with the returned `record` and `serverVersion` (`syncStatus: 'synced'`), sets the `syncQueue` item to `'synced'` (clearing `conflictData`), and appends `CONFLICT_RESOLVED` to `auditLogs` with `before` (conflict pair) and `after` (resolved record).
3. `client/src/sync/useAutoSync.ts`
   - Hook mounted once inside `AppShell`.
   - Subscribes to `window.addEventListener('online', ...)` and `offline` events, tracks `isOnline`, `isSyncing`, and `lastSyncError`, triggers `runSync()` on reconnect, and exposes `triggerSync()`.

**Part B — Conflict Drawer, Auth Modal & Audit UI (`intentional-ui`):**
4. `client/src/features/auth/AuthModal.tsx`
   - Crisp Login / Register segmented modal (`shopName`, `email`, `password`, `upiId`) calling `/api/auth/login` or `/api/auth/register`, saving session via `authStore`, and immediately triggering `runSync()`.
5. `client/src/components/ConflictDrawer.tsx`
   - Slide-over panel triggered by clicking the crimson conflict pill in `SyncBadge`.
   - Lists every `syncQueue` entry with `status === 'conflict'` via `useLiveQuery`.
   - Renders a 2-column monospace comparison table (**Your Offline Edit** vs. **Server Record**, highlighting differing fields and `baseVersion` vs. `serverVersion`) with two actions: **Keep Local** (`#D9480F`) and **Keep Server** (`1px` border neutral button).
6. `client/src/pages/AuditLog.tsx`
   - Filter pills: `All`, `Sales`, `Payments`, `Stock`, `Edits`, `Sync & Conflicts`.
   - Reverse-chronological activity feed (`useAuditLogs`) displaying:
     - Timestamp in `JetBrains Mono` (`tabular-nums`), color-coded action tag, plain-English summary, and `Synced` / `Local` status dot.
     - Expandable **Before -> After** key-value diff block (only rendering changed/relevant keys so judges can inspect exact balance and stock transitions in 2 seconds).
7. `client/src/components/SyncBadge.tsx` & `client/src/components/AppShell.tsx`
   - Connect `SyncBadge` to live `useAutoSync()` state (spinning sync icon during flush, clickable crimson conflict count opening `ConflictDrawer`, and "Sign in to Sync" pill opening `AuthModal` when unauthenticated).

### 5.3 Verification Gate (Must Pass Before Phase 6)
- [ ] Register a merchant account in `AuthModal` -> verify token persists across page reload and `SyncBadge` shows `Online`.
- [ ] Turn on **Offline** in DevTools -> record 1 credit sale and 1 cash payment -> verify `SyncBadge` shows `2 pending` -> turn **Offline** off -> verify outbox auto-flushes to `0 pending` and MongoDB Atlas reflects exact updated balance and stock.
- [ ] Open `/audit` both **online and offline**: verify every sale, payment, stock change, and sync event appears with exact timestamps and expandable `Before -> After` values.
- [ ] Inject a server conflict via `POST /api/sync/simulate-conflict` on a synced customer, edit that customer's credit limit offline, then reconnect -> verify crimson `1 conflict` badge appears -> open `ConflictDrawer` -> click **Keep Local** -> verify conflict clears, `version` increments, and both `CONFLICT_DETECTED` and `CONFLICT_RESOLVED` appear in `/audit`.


---

## Phase 6: UPI Payment Reminders, Kannada/Hindi Voice Entry & Offline Privacy (Hours 17–19)

**Active Antigravity Skills:**
- Part A (UPI Builder, Voice Parser & PIN Crypto): `pragmatic-code`
- Part B (Reminder Modal, Voice Button & Lock Screen): `intentional-ui`
- Part C (Reminder Templates & Error Microcopy): `clean-copy`

### 6.1 Objectives
- Generate editable, itemized customer payment reminder drafts embedding a simulated `upi://pay` deep-link, scannable QR code (compatible with your free UPI demo repo), and 1-tap WhatsApp / Copy actions.
- Add hands-free **Kannada (`kn-IN`) / Hindi (`hi-IN`) / English (`en-IN`)** voice entry using the browser Web Speech API to pre-fill `QuickBillModal`.
- Ship offline-capable **Data Privacy** controls: 4-digit SHA-256 hashed PIN app-lock and a 1-tap PII phone-masking toggle.

### 6.2 Exact Files to Create / Edit

**Part A — Pure Logic (`pragmatic-code`):**
1. `client/src/features/reminders/upiBuilder.ts`
   - `buildUpiDeepLink({ upiId, shopName, amount, customerName }): string` — Returns URL-encoded `upi://pay?pa=<upiId>&pn=<shopName>&am=<amount>&cu=INR&tn=UdhaarOS-<customerName>`.
   - `buildReminderDraft({ shopName, customer, recentSales, upiLink, demoUpiUrl? }): string` — Builds a plain, editable itemized reminder listing the last 3 credit sales (date + items + ₹ amount), total outstanding balance, and the clickable UPI link (plus optional link to your free UPI demo repo if configured in Settings).
   - `buildWhatsAppShareUrl(phone: string, message: string): string` — Strips non-digits, prefixes `91` if 10 digits, returns `https://wa.me/<digits>?text=<encodeURIComponent(message)>`.
2. `client/src/features/voice/voiceParser.ts`
   - `parseVoiceOrder(transcript: string, customers: Customer[], products: Product[])` — Returns `{ customerId?: string; productId?: string; qty: number; rawTranscript: string }`.
   - Normalizes transcript to lowercase and maps common regional grocery keywords + number words (e.g., `akki` / `ಅಕ್ಕಿ` / `chawal` / `चावल` -> `rice`, `bele` / `ಬೇಳೆ` / `dal` / `दाल` -> `dal`, `enne` / `ಎಣ್ಣೆ` / `tel` / `तेल` -> `oil`, `sakkare` / `ಸಕ್ಕರೆ` / `cheeni` / `चीनी` -> `sugar`, `ಒಂದು/ek` -> `1`, `ಎರಡು/do` -> `2`, `ಮೂರು/teen` -> `3`).
   - Matches tokens against local Dexie `customers` and `products` names via case-insensitive substring matching; defaults `qty` to `1` if no number is spoken.
3. `client/src/features/privacy/pinCrypto.ts`
   - `hashPin(pin: string): Promise<string>` — Uses browser-native `crypto.subtle.digest('SHA-256', ...)` (works 100% offline, zero dependencies) and returns hex string.
   - `setAppPin(pin: string)`, `verifyAppPin(pin: string): Promise<boolean>`, `clearAppPin()` — Reads/writes `pinHash` in Dexie `appMeta`.
   - `usePrivacySettings()` — Reactive `useLiveQuery` hook reading `maskPii` (boolean) and `hasPin` (boolean) from `appMeta`, plus `toggleMaskPii()`.

**Part B — UI Components (`intentional-ui` & `clean-copy`):**
4. `client/src/features/reminders/ReminderModal.tsx`
   - Opened from **Send Reminder** on `CustomerDetail.tsx`.
   - Displays scannable `QRCodeSVG` (from `qrcode.react`) encoding the `upi://pay` URI, monospace amount badge, and an editable `<textarea>` pre-filled by `buildReminderDraft()`.
   - Three actions: **Copy Message**, **Share on WhatsApp** (opens `wa.me` in new tab), and **Open UPI Link** (or embedded free UPI demo preview).
5. `client/src/features/voice/VoiceEntryButton.tsx`
   - Compact microphone trigger inside `QuickBillModal.tsx` with a 3-way language pill (`ಕನ್ನಡ` | `हिन्दी` | `EN`).
   - Uses `window.SpeechRecognition || window.webkitSpeechRecognition`, shows live listening state + interim transcript, runs `parseVoiceOrder()`, and pre-fills the Customer, Product, and Qty fields in `QuickBillModal` for 1-tap merchant confirmation.
   - Graceful fallback: if unsupported or browser speech recognition errors offline, displays a 1-sentence inline notice ("Voice recognition requires Chrome/Edge with speech service available; enter items manually below.").
6. `client/src/components/PinLock.tsx`
   - Full-screen matte overlay (`#F7F6F2` paper surface, crisp `1px` keypad grid) rendered when `hasPin` is true and session is locked.
   - Unlocks entirely offline via `verifyAppPin()`.
7. `client/src/components/AppShell.tsx` & `client/src/pages/CustomerDetail.tsx`
   - Add a **Lock** icon button in `AppShell` header (visible when PIN is configured) and wire `ReminderModal` into `CustomerDetail.tsx`.
   - Connect `maskPii` from `usePrivacySettings()` to `maskPhone()` across `Dashboard.tsx`, `Customers.tsx`, and `CustomerDetail.tsx`.

### 6.3 Verification Gate (Must Pass Before Phase 7)
- [ ] Open any customer with a balance > ₹0 -> click **Send Reminder**: verify the itemized draft lists recent credit sales, renders a valid `upi://pay?...` QR code, allows editing the message, and copies/opens `wa.me` cleanly.
- [ ] Open **Quick Bill** -> switch voice language to `ಕನ್ನಡ` or `हिन्दी` (or `EN`) -> speak `"Ramesh 2 rice"` -> verify customer, product, and qty auto-populate in the form.
- [ ] Set a 4-digit PIN, toggle **Mask Customer Phones** ON, enable **Offline** mode, and reload the page: verify the PIN lock blocks access offline, unlocks with the correct PIN, and all phone numbers display as `******XXXX`.
````[cite: 1, 2]


---

## Phase 7: Judge Demo Harness, Deployment & Pre-Judging Audit (Hours 19–24)

**Active Antigravity Skills:**
- Part A (Demo Harness & Settings): `pragmatic-code` -> `intentional-ui`
- Part B (Deployment & Live Debugging): `surgical-debug`
- Part C (Final Cleanup & README): `repo-surgery` -> `clean-copy`

### 7.1 Objectives
- Build the `/settings` page with the **Merchant Profile**, **Privacy Controls**, and the 4-button **Judge Test Harness** so every PS05 rubric scenario (offline resilience, duplicate packet idempotency, balance/stock conflict resolution, sample data) can be demonstrated cleanly in 1 click.
- Deploy `client/` to Vercel (Hobby HTTPS) and `server/` to Vercel Serverless Functions (for live HTTPS phone demos) or run `server/` locally (`localhost:5000`) connected to MongoDB Atlas M0 for zero-latency judging.
- Run `/repo-surgery` to purge dead code, finalize `README.md`, and complete a full dry run of the 4-minute judge demo.

### 7.2 Exact Files to Create / Edit

**Part A — Judge Demo Harness & Settings (`pragmatic-code` -> `intentional-ui`):**
1. `client/src/sync/simulator.ts`
   - `toggleSimulateOffline()`: Flips `simulateOffline` boolean in Dexie `appMeta` (immediately respected by `lib/api.ts` and `SyncBadge.tsx`).
   - `replayLastSyncedPacket()`:
     - Finds the most recent `syncQueue` entry with `status === 'synced'`.
     - Sends that exact mutation payload and `idempotencyKey` directly to `POST /api/sync/push`.
     - Confirms server returns `status: 'duplicate_ignored'`, logs a `DUPLICATE_IGNORED` entry to local `auditLogs`, and returns the server response object for an on-screen toast/banner.
   - `triggerDemoConflict()`:
     - Picks the first synced `customer` (or `product`) in Dexie.
     - Calls `POST /api/sync/simulate-conflict` to mutate its `creditLimit` (e.g., `+500`) and bump `version` on MongoDB without telling the client.
     - Immediately queues a conflicting local `CUSTOMER_UPSERT` with the stale `baseVersion` (e.g., `creditLimit + 250`) and calls `runSync()`.
     - Opens `ConflictDrawer` automatically with the live Local vs. Server diff ready for the judge to resolve.
2. `client/src/pages/Settings.tsx`
   - **Merchant & Sync Card:** Displays signed-in `shopName`, `email`, `upiId`, `lastSyncAt`, plus **Sign In / Sign Out** and optional **Free UPI Demo Repo URL** override input.
   - **Data Privacy Card:** 4-digit PIN setup/change/remove (`pinCrypto.ts`), **Lock App Now** button, and **Mask Customer Phone Numbers** toggle (`maskPii`).
   - **Judge Demo Harness Card (4 Action Buttons):**
     1. **Load Sample Kirana Store** (`seedSampleKiranaStore()`) + **Clear Local Data** (`clearLocalDatabase()`).
     2. **Simulate Offline Mode** toggle switch (`toggleSimulateOffline()`).
     3. **Replay Last Sync Packet** (`replayLastSyncedPacket()`) — renders inline result badge (`duplicate_ignored — 0 balance change`).
     4. **Inject Live Server Conflict** (`triggerDemoConflict()`) — immediately surfaces the crimson conflict pill and `ConflictDrawer`.

**Part B — Production Deployment Config (`surgical-debug`):**
3. `client/vercel.json`
   - SPA fallback rewrite so refreshing `/customers`, `/inventory`, `/audit`, or `/settings` on Vercel never returns `404`:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```
4. **Backend (`server/` — Vercel Serverless Functions or Local `localhost:5000`):**
   - Primary judging setup: run `npm start` in `server/` on `localhost:5000` connected to MongoDB Atlas M0 for zero-latency responses.
   - HTTPS phone demo setup: deploy `server/` as Vercel Serverless Functions with `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_ORIGIN=https://<your-app>.vercel.app`.
5. **Vercel (`client/`):**
   - Root Directory: `client`
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variable: `VITE_API_URL=http://localhost:5000/api` (or `https://<your-api>.vercel.app/api` for phone demos).
6. **Venue Wi-Fi Fallback:** Keep local `server` (`npm start`) ready on laptop in case venue Wi-Fi drops during judging.

**Part C — Final Audit & Documentation (`repo-surgery` -> `clean-copy`):**
7. Run `/repo-surgery` across `client/` and `server/` to delete any unused components, leftover template CSS (`App.css`, `vite.svg`), dead routes, or commented-out debug code.
8. `README.md` — Concise setup steps, architecture diagram (Dexie Outbox -> Express Idempotent Sync -> MongoDB Atlas), rubric coverage checklist, and 4-minute demo instructions.

### 7.3 Final Pre-Judging Verification Gate
- [ ] **Health & Latency Check:** Hit `http://localhost:5000/api/health` (or `https://<your-api>.vercel.app/api/health`) before judging to confirm `200 OK` and MongoDB Atlas connectivity.
- [ ] **Real Airplane Mode Test (20% Rubric):** Open Vercel URL on phone (or Chrome), install PWA, turn on **Airplane Mode**, record 1 credit sale + 1 cash payment, hard-close and reopen the app — verify zero data loss and exact balances/stock.
- [ ] **Idempotency & Conflict Test (25% Rubric):** Turn off Airplane Mode -> verify auto-sync flushes outbox -> click **Replay Last Sync Packet** -> verify `duplicate_ignored` and unchanged balance -> click **Inject Live Server Conflict** -> resolve in `ConflictDrawer`.
- [ ] **Ledger & Audit Trail Test (35% Rubric):** Confirm sold items deducted stock and triggered low-stock alert; inspect `/audit` for every sale, payment, stock edit, sync push, duplicate rejection, and conflict resolution with timestamps and `before`/`after` values.
- [ ] **Usability & Privacy Test (20% Rubric):** Test 4-digit PIN lock offline, toggle PII phone masking, test Kannada/Hindi voice pre-fill in Quick Bill, and open an itemized Payment Reminder with `upi://pay` QR + WhatsApp share.
- [ ] **Clean Build Gate:** `cd client && npm run build` passes with zero errors after `/repo-surgery`.
- [ ] **Responsive Web & Mobile PWA Gate:** Every page (`Login`, `Counter`, `Customers`, `Inventory`, `SyncOutbox`) works cleanly on both mobile (`375px`+ touch targets `min-h-11`, installable PWA) and desktop (`lg:`+ multi-column layouts).

---

## Post-Hackathon Roadmap (v2 — React Native Mobile App)

- Keep the Express + MongoDB REST API (`CONTRACT.md`) unchanged as the shared backend.
- Port the web PWA to **React Native (Expo + TypeScript + NativeWind)** after the 24-hour sprint.
- Reuse `contract.ts`, `upiBuilder.ts`, and `voiceParser.ts` directly; swap Dexie IndexedDB for `expo-sqlite` while preserving the `syncQueue` outbox schema; upgrade to native Android UPI intents and `expo-local-authentication` biometric/PIN lock.
````[cite: 1, 2]

