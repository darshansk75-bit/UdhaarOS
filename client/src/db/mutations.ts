import { db } from './dexie'
import type {
  AuditLog,
  Customer,
  LedgerEntry,
  LedgerItem,
  Product,
  SyncMutation,
} from '../types/contract'

const roundMoney = (value: number) => Math.round(value * 100) / 100

export async function upsertCustomerLocal(input: {
  id?: string
  name: string
  phone: string
  creditLimit: number
}): Promise<Customer> {
  const now = new Date().toISOString()
  return db.transaction('rw', db.customers, db.syncQueue, db.auditLogs, async () => {
    const existing = input.id ? await db.customers.get(input.id) : undefined
    const id = existing?.id ?? input.id ?? crypto.randomUUID()
    const baseVersion = existing?.version ?? 0
    const customer: Customer = {
      id,
      name: input.name.trim(),
      phone: input.phone.trim(),
      balance: existing?.balance ?? 0,
      creditLimit: roundMoney(input.creditLimit),
      version: existing ? existing.version + 1 : 1,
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
      before: existing ? { name: existing.name, phone: existing.phone, creditLimit: existing.creditLimit } : null,
      after: { name: customer.name, phone: customer.phone, creditLimit: customer.creditLimit },
      timestamp: now,
      synced: false,
    }
    await db.auditLogs.put(audit)

    return customer
  })
}

export async function upsertProductLocal(input: {
  id?: string
  name: string
  sku: string
  unit: string
  price: number
  stockQty: number
  lowStockThreshold: number
}): Promise<Product> {
  const now = new Date().toISOString()
  return db.transaction('rw', db.products, db.syncQueue, db.auditLogs, async () => {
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
      version: existing ? existing.version + 1 : 1,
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

export async function adjustStockLocal(input: {
  productId: string
  deltaQty: number
  reason: string
}): Promise<void> {
  const now = new Date().toISOString()
  await db.transaction('rw', db.products, db.syncQueue, db.auditLogs, async () => {
    const product = await db.products.get(input.productId)
    if (!product) throw new Error('Product not found.')

    const nextQty = product.stockQty + input.deltaQty
    await db.products.update(product.id, {
      stockQty: nextQty,
      version: product.version + 1,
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
        deltaQty: input.deltaQty,
        reason: input.reason.trim() || 'Manual stock adjustment',
      },
      createdAt: now,
      status: 'pending',
    })

    await db.auditLogs.put({
      id: crypto.randomUUID(),
      action: 'STOCK_ADJUST',
      entityType: 'product',
      entityId: product.id,
      summary: `Adjusted ${product.name} stock by ${input.deltaQty > 0 ? `+${input.deltaQty}` : input.deltaQty}`,
      before: { stockQty: product.stockQty },
      after: { stockQty: nextQty },
      timestamp: now,
      synced: false,
    })
  })
}

export async function recordCreditSaleLocal(input: {
  customerId: string
  items: LedgerItem[]
  note: string
}): Promise<LedgerEntry> {
  const now = new Date().toISOString()
  const amount = roundMoney(input.items.reduce((sum, item) => sum + item.lineTotal, 0))
  if (amount <= 0) throw new Error('Credit sale total must be greater than zero.')

  return db.transaction('rw', db.customers, db.products, db.ledgerEntries, db.syncQueue, db.auditLogs, async () => {
    const customer = await db.customers.get(input.customerId)
    if (!customer) throw new Error('Select a valid customer.')

    const id = crypto.randomUUID()
    const idempotencyKey = crypto.randomUUID()
    const entry: LedgerEntry = {
      id,
      idempotencyKey,
      customerId: customer.id,
      type: 'CREDIT_SALE',
      amount,
      items: input.items,
      note: input.note.trim(),
      createdAt: now,
      syncStatus: 'pending',
    }
    await db.ledgerEntries.put(entry)

    const nextBalance = roundMoney(customer.balance + amount)
    await db.customers.update(customer.id, {
      balance: nextBalance,
      version: customer.version + 1,
      updatedAt: now,
      syncStatus: 'pending',
    })

    for (const item of input.items) {
      const product = await db.products.get(item.productId)
      if (product) {
        await db.products.update(product.id, {
          stockQty: product.stockQty - item.qty,
          version: product.version + 1,
          updatedAt: now,
          syncStatus: 'pending',
        })
      }
    }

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
        items: input.items,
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
      before: { balance: customer.balance },
      after: { balance: nextBalance },
      timestamp: now,
      synced: false,
    })

    return entry
  })
}

export async function recordCashPaymentLocal(input: {
  customerId: string
  amount: number
  note: string
}): Promise<LedgerEntry> {
  const now = new Date().toISOString()
  const amount = roundMoney(input.amount)
  if (amount <= 0) throw new Error('Payment amount must be greater than zero.')

  return db.transaction('rw', db.customers, db.ledgerEntries, db.syncQueue, db.auditLogs, async () => {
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
      note: input.note.trim(),
      createdAt: now,
      syncStatus: 'pending',
    }
    await db.ledgerEntries.put(entry)

    const nextBalance = roundMoney(customer.balance - amount)
    await db.customers.update(customer.id, {
      balance: nextBalance,
      version: customer.version + 1,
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
