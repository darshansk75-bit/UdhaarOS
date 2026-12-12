import { db, roundMoney } from './dexie'
import type {
  AuditLog,
  Customer,
  LedgerEntry,
  LedgerItem,
  Product,
  SyncMutation,
} from '../types/contract'

const RW_TABLES = [db.customers, db.products, db.ledgerEntries, db.syncQueue, db.auditLogs]

export async function upsertCustomer(input: {
  id?: string
  name: string
  phone: string
  creditLimit: number
}): Promise<Customer> {
  const now = new Date().toISOString()
  return db.transaction('rw', RW_TABLES, async () => {
    const existing = input.id ? await db.customers.get(input.id) : undefined
    const id = existing?.id ?? input.id ?? crypto.randomUUID()
    const baseVersion = existing?.version ?? 0
    const customer: Customer = {
      id,
      name: input.name.trim(),
      phone: input.phone.trim(),
      balance: existing?.balance ?? 0,
      creditLimit: roundMoney(input.creditLimit),
      version: existing?.version ?? 0,
      updatedAt: now,
      syncStatus: 'pending',
    }

    await db.customers.put(customer)

    const mutation: SyncMutation = {
      idempotencyKey: crypto.randomUUID(),
      entityType: 'customer',
      entityId: id,
      mutationType: 'CUSTOMER_UPSERT',
      baseVersion,
      payload: {
        id,
        name: customer.name,
        phone: customer.phone,
        creditLimit: customer.creditLimit,
        balance: customer.balance,
      },
      createdAt: now,
      status: 'pending',
    }
    await db.syncQueue.put(mutation)

    const audit: AuditLog = {
      id: crypto.randomUUID(),
      action: 'CUSTOMER_EDIT',
      entityType: 'customer',
      entityId: id,
      summary: existing ? `Updated customer ${customer.name}` : `Added customer ${customer.name}`,
      before: existing
        ? { name: existing.name, phone: existing.phone, creditLimit: existing.creditLimit }
        : null,
      after: { name: customer.name, phone: customer.phone, creditLimit: customer.creditLimit },
      timestamp: now,
      synced: false,
    }
    await db.auditLogs.put(audit)

    return customer
  })
}

export async function upsertProduct(input: {
  id?: string
  name: string
  sku: string
  unit: string
  price: number
  stockQty: number
  lowStockThreshold: number
}): Promise<Product> {
  const now = new Date().toISOString()
  return db.transaction('rw', RW_TABLES, async () => {
    const existing = input.id ? await db.products.get(input.id) : undefined
    const id = existing?.id ?? input.id ?? crypto.randomUUID()
    const baseVersion = existing?.version ?? 0
    const product: Product = {
      id,
      name: input.name.trim(),
      sku: input.sku.trim(),
      unit: input.unit.trim() || 'pcs',
      price: roundMoney(input.price),
      stockQty: input.stockQty,
      lowStockThreshold: input.lowStockThreshold,
      version: existing?.version ?? 0,
      updatedAt: now,
      syncStatus: 'pending',
    }

    await db.products.put(product)

    const mutation: SyncMutation = {
      idempotencyKey: crypto.randomUUID(),
      entityType: 'product',
      entityId: id,
      mutationType: 'PRODUCT_UPSERT',
      baseVersion,
      payload: {
        id,
        name: product.name,
        sku: product.sku,
        unit: product.unit,
        price: product.price,
        stockQty: product.stockQty,
        lowStockThreshold: product.lowStockThreshold,
      },
      createdAt: now,
      status: 'pending',
    }
    await db.syncQueue.put(mutation)

    const audit: AuditLog = {
      id: crypto.randomUUID(),
      action: 'PRODUCT_EDIT',
      entityType: 'product',
      entityId: id,
      summary: existing ? `Updated product ${product.name}` : `Added product ${product.name}`,
      before: existing ? { price: existing.price, stockQty: existing.stockQty } : null,
      after: { price: product.price, stockQty: product.stockQty },
      timestamp: now,
      synced: false,
    }
    await db.auditLogs.put(audit)

    return product
  })
}

export async function adjustStock(
  productId: string,
  deltaQty: number,
  reason: string,
): Promise<void> {
  const now = new Date().toISOString()
  await db.transaction('rw', RW_TABLES, async () => {
    const product = await db.products.get(productId)
    if (!product) throw new Error('Product not found.')
    const nextQty = product.stockQty + deltaQty
    if (nextQty < 0) throw new Error('Stock quantity cannot be negative.')

    await db.products.update(product.id, {
      stockQty: nextQty,
      updatedAt: now,
      syncStatus: 'pending',
    })

    await db.syncQueue.put({
      idempotencyKey: crypto.randomUUID(),
      entityType: 'product',
      entityId: product.id,
      mutationType: 'STOCK_ADJUST',
      baseVersion: product.version,
      payload: {
        productId: product.id,
        deltaQty,
        reason: reason.trim() || 'Manual stock adjustment',
      },
      createdAt: now,
      status: 'pending',
    })

    await db.auditLogs.put({
      id: crypto.randomUUID(),
      action: 'STOCK_ADJUST',
      entityType: 'product',
      entityId: product.id,
      summary: `Adjusted ${product.name} stock by ${deltaQty > 0 ? `+${deltaQty}` : deltaQty}`,
      before: { stockQty: product.stockQty },
      after: { stockQty: nextQty },
      timestamp: now,
      synced: false,
    })
  })
}

export async function recordCreditSale(input: {
  customerId: string
  items: { productId: string; qty: number }[]
  note?: string
}): Promise<LedgerEntry> {
  if (input.items.length === 0) {
    throw new Error('Add at least one item to record a credit sale.')
  }

  const now = new Date().toISOString()
  return db.transaction('rw', RW_TABLES, async () => {
    const customer = await db.customers.get(input.customerId)
    if (!customer) throw new Error('Select a valid customer.')

    const resolvedItems: LedgerItem[] = []
    const beforeStock: Record<string, number> = {}
    const afterStock: Record<string, number> = {}

    for (const item of input.items) {
      if (item.qty <= 0) throw new Error('Item quantity must be greater than zero.')
      const product = await db.products.get(item.productId)
      if (!product) throw new Error('Selected product was not found.')
      if (product.stockQty < item.qty) {
        throw new Error(`Insufficient stock for ${product.name}.`)
      }

      const lineTotal = roundMoney(product.price * item.qty)
      resolvedItems.push({
        productId: product.id,
        productName: product.name,
        qty: item.qty,
        unitPrice: product.price,
        lineTotal,
      })

      beforeStock[product.sku || product.name] = product.stockQty
      const nextStock = product.stockQty - item.qty
      afterStock[product.sku || product.name] = nextStock

      await db.products.update(product.id, {
        stockQty: nextStock,
        updatedAt: now,
        syncStatus: 'pending',
      })
    }

    const amount = roundMoney(resolvedItems.reduce((sum, item) => sum + item.lineTotal, 0))
    const id = crypto.randomUUID()
    const idempotencyKey = crypto.randomUUID()

    const entry: LedgerEntry = {
      id,
      idempotencyKey,
      customerId: customer.id,
      type: 'CREDIT_SALE',
      amount,
      items: resolvedItems,
      note: (input.note || '').trim(),
      createdAt: now,
      syncStatus: 'pending',
    }
    await db.ledgerEntries.put(entry)

    const nextBalance = roundMoney(customer.balance + amount)
    await db.customers.update(customer.id, {
      balance: nextBalance,
      updatedAt: now,
      syncStatus: 'pending',
    })

    await db.syncQueue.put({
      idempotencyKey,
      entityType: 'ledger',
      entityId: id,
      mutationType: 'CREDIT_SALE',
      baseVersion: customer.version,
      payload: {
        id,
        customerId: customer.id,
        amount,
        items: resolvedItems,
        note: entry.note,
        createdAt: now,
      },
      createdAt: now,
      status: 'pending',
    })

    await db.auditLogs.put({
      id: crypto.randomUUID(),
      action: 'CREDIT_SALE',
      entityType: 'ledger',
      entityId: id,
      summary: `Credit sale ₹${amount.toFixed(2)} to ${customer.name}`,
      before: { balance: customer.balance, stock: beforeStock },
      after: { balance: nextBalance, stock: afterStock },
      timestamp: now,
      synced: false,
    })

    return entry
  })
}

export async function recordCashPayment(input: {
  customerId: string
  amount: number
  note?: string
}): Promise<LedgerEntry> {
  const amount = roundMoney(input.amount)
  if (amount <= 0) throw new Error('Payment amount must be greater than zero.')

  const now = new Date().toISOString()
  return db.transaction('rw', RW_TABLES, async () => {
    const customer = await db.customers.get(input.customerId)
    if (!customer) throw new Error('Select a valid customer.')

    const id = crypto.randomUUID()
    const idempotencyKey = crypto.randomUUID()
    const entry: LedgerEntry = {
      id,
      idempotencyKey,
      customerId: customer.id,
      type: 'CASH_PAYMENT',
      amount,
      items: [],
      note: (input.note || '').trim(),
      createdAt: now,
      syncStatus: 'pending',
    }
    await db.ledgerEntries.put(entry)

    const nextBalance = roundMoney(customer.balance - amount)
    await db.customers.update(customer.id, {
      balance: nextBalance,
      updatedAt: now,
      syncStatus: 'pending',
    })

    await db.syncQueue.put({
      idempotencyKey,
      entityType: 'ledger',
      entityId: id,
      mutationType: 'CASH_PAYMENT',
      baseVersion: customer.version,
      payload: {
        id,
        customerId: customer.id,
        amount,
        note: entry.note,
        createdAt: now,
      },
      createdAt: now,
      status: 'pending',
    })

    await db.auditLogs.put({
      id: crypto.randomUUID(),
      action: 'CASH_PAYMENT',
      entityType: 'ledger',
      entityId: id,
      summary: `Cash payment ₹${amount.toFixed(2)} from ${customer.name}`,
      before: { balance: customer.balance },
      after: { balance: nextBalance },
      timestamp: now,
      synced: false,
    })

    return entry
  })
}

export const upsertCustomerLocal = upsertCustomer
export const upsertProductLocal = upsertProduct
export const adjustStockLocal = (input: { productId: string; deltaQty: number; reason: string }) =>
  adjustStock(input.productId, input.deltaQty, input.reason)
export const recordCreditSaleLocal = (input: {
  customerId: string
  items: LedgerItem[]
  note: string
}) => recordCreditSale({ customerId: input.customerId, items: input.items, note: input.note })
export const recordCashPaymentLocal = recordCashPayment
