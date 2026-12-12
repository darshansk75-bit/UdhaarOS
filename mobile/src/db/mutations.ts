import { getDb, newId, notifyDbChange, roundMoney } from './sqlite'
import type { Customer, LedgerEntry, LedgerItem, Product } from '../types/contract'

export async function upsertCustomer(input: {
  id?: string
  name: string
  phone: string
  creditLimit: number
}): Promise<Customer> {
  const db = await getDb()
  const now = new Date().toISOString()
  let result!: Customer

  await db.withTransactionAsync(async () => {
    const existing = input.id
      ? await db.getFirstAsync<Customer>('SELECT * FROM customers WHERE id = ?', input.id)
      : null
    const id = existing?.id ?? input.id ?? newId()
    const baseVersion = existing?.version ?? 0
    result = {
      id,
      name: input.name.trim(),
      phone: input.phone.trim(),
      balance: existing?.balance ?? 0,
      creditLimit: roundMoney(input.creditLimit),
      version: existing?.version ?? 0,
      updatedAt: now,
      syncStatus: 'pending',
    }

    await db.runAsync(
      'INSERT OR REPLACE INTO customers (id, name, phone, balance, creditLimit, version, updatedAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      result.id,
      result.name,
      result.phone,
      result.balance,
      result.creditLimit,
      result.version,
      result.updatedAt,
      result.syncStatus,
    )

    await db.runAsync(
      'INSERT OR REPLACE INTO sync_queue (idempotencyKey, entityType, entityId, mutationType, baseVersion, payload, createdAt, status, conflictData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'customer',
      result.id,
      'CUSTOMER_UPSERT',
      baseVersion,
      JSON.stringify({
        id: result.id,
        name: result.name,
        phone: result.phone,
        creditLimit: result.creditLimit,
        balance: result.balance,
      }),
      now,
      'pending',
      null,
    )

    await db.runAsync(
      'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'CUSTOMER_EDIT',
      'customer',
      result.id,
      existing ? `Updated customer ${result.name}` : `Added customer ${result.name}`,
      existing
        ? JSON.stringify({
            name: existing.name,
            phone: existing.phone,
            creditLimit: existing.creditLimit,
          })
        : null,
      JSON.stringify({
        name: result.name,
        phone: result.phone,
        creditLimit: result.creditLimit,
      }),
      now,
      0,
    )
  })

  notifyDbChange()
  return result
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
  const db = await getDb()
  const now = new Date().toISOString()
  let result!: Product

  await db.withTransactionAsync(async () => {
    const existing = input.id
      ? await db.getFirstAsync<Product>('SELECT * FROM products WHERE id = ?', input.id)
      : null
    const id = existing?.id ?? input.id ?? newId()
    const baseVersion = existing?.version ?? 0
    result = {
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

    await db.runAsync(
      'INSERT OR REPLACE INTO products (id, name, sku, unit, price, stockQty, lowStockThreshold, version, updatedAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      result.id,
      result.name,
      result.sku,
      result.unit,
      result.price,
      result.stockQty,
      result.lowStockThreshold,
      result.version,
      result.updatedAt,
      result.syncStatus,
    )

    await db.runAsync(
      'INSERT OR REPLACE INTO sync_queue (idempotencyKey, entityType, entityId, mutationType, baseVersion, payload, createdAt, status, conflictData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'product',
      result.id,
      'PRODUCT_UPSERT',
      baseVersion,
      JSON.stringify({
        id: result.id,
        name: result.name,
        sku: result.sku,
        unit: result.unit,
        price: result.price,
        stockQty: result.stockQty,
        lowStockThreshold: result.lowStockThreshold,
      }),
      now,
      'pending',
      null,
    )

    await db.runAsync(
      'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'PRODUCT_EDIT',
      'product',
      result.id,
      existing ? `Updated product ${result.name}` : `Added product ${result.name}`,
      existing ? JSON.stringify({ price: existing.price, stockQty: existing.stockQty }) : null,
      JSON.stringify({ price: result.price, stockQty: result.stockQty }),
      now,
      0,
    )
  })

  notifyDbChange()
  return result
}

export async function adjustStock(
  productId: string,
  deltaQty: number,
  reason: string,
): Promise<void> {
  const db = await getDb()
  const now = new Date().toISOString()

  await db.withTransactionAsync(async () => {
    const product = await db.getFirstAsync<Product>(
      'SELECT * FROM products WHERE id = ?',
      productId,
    )
    if (!product) throw new Error('Product not found.')
    const nextQty = product.stockQty + deltaQty
    if (nextQty < 0) throw new Error('Stock quantity cannot be negative.')

    await db.runAsync(
      'UPDATE products SET stockQty = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
      nextQty,
      now,
      'pending',
      product.id,
    )

    await db.runAsync(
      'INSERT OR REPLACE INTO sync_queue (idempotencyKey, entityType, entityId, mutationType, baseVersion, payload, createdAt, status, conflictData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'product',
      product.id,
      'STOCK_ADJUST',
      product.version,
      JSON.stringify({
        productId: product.id,
        deltaQty,
        reason: reason.trim() || 'Manual stock adjustment',
      }),
      now,
      'pending',
      null,
    )

    await db.runAsync(
      'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'STOCK_ADJUST',
      'product',
      product.id,
      `Adjusted ${product.name} stock by ${deltaQty > 0 ? `+${deltaQty}` : deltaQty}`,
      JSON.stringify({ stockQty: product.stockQty }),
      JSON.stringify({ stockQty: nextQty }),
      now,
      0,
    )
  })

  notifyDbChange()
}

export async function recordCreditSale(input: {
  customerId: string
  items: { productId: string; qty: number }[]
  note?: string
}): Promise<LedgerEntry> {
  if (input.items.length === 0) {
    throw new Error('Add at least one item to record a credit sale.')
  }

  const db = await getDb()
  const now = new Date().toISOString()
  let entry!: LedgerEntry

  await db.withTransactionAsync(async () => {
    const customer = await db.getFirstAsync<Customer>(
      'SELECT * FROM customers WHERE id = ?',
      input.customerId,
    )
    if (!customer) throw new Error('Select a valid customer.')

    const resolvedItems: LedgerItem[] = []
    const beforeStock: Record<string, number> = {}
    const afterStock: Record<string, number> = {}

    for (const item of input.items) {
      if (item.qty <= 0) throw new Error('Item quantity must be greater than zero.')
      const product = await db.getFirstAsync<Product>(
        'SELECT * FROM products WHERE id = ?',
        item.productId,
      )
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

      await db.runAsync(
        'UPDATE products SET stockQty = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
        nextStock,
        now,
        'pending',
        product.id,
      )
    }

    const amount = roundMoney(resolvedItems.reduce((sum, item) => sum + item.lineTotal, 0))
    const id = newId()
    const idempotencyKey = newId()

    entry = {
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

    await db.runAsync(
      'INSERT INTO ledger_entries (id, idempotencyKey, customerId, type, amount, items, note, createdAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      entry.id,
      entry.idempotencyKey,
      entry.customerId,
      entry.type,
      entry.amount,
      JSON.stringify(entry.items),
      entry.note,
      entry.createdAt,
      entry.syncStatus,
    )

    const nextBalance = roundMoney(customer.balance + amount)
    await db.runAsync(
      'UPDATE customers SET balance = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
      nextBalance,
      now,
      'pending',
      customer.id,
    )

    await db.runAsync(
      'INSERT INTO sync_queue (idempotencyKey, entityType, entityId, mutationType, baseVersion, payload, createdAt, status, conflictData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      idempotencyKey,
      'ledger',
      id,
      'CREDIT_SALE',
      customer.version,
      JSON.stringify({
        id,
        customerId: customer.id,
        amount,
        items: resolvedItems,
        note: entry.note,
        createdAt: now,
      }),
      now,
      'pending',
      null,
    )

    await db.runAsync(
      'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'CREDIT_SALE',
      'ledger',
      id,
      `Credit sale ₹${amount.toFixed(2)} to ${customer.name}`,
      JSON.stringify({ balance: customer.balance, stock: beforeStock }),
      JSON.stringify({ balance: nextBalance, stock: afterStock }),
      now,
      0,
    )
  })

  notifyDbChange()
  return entry
}

export async function recordCashPayment(input: {
  customerId: string
  amount: number
  note?: string
}): Promise<LedgerEntry> {
  const amount = roundMoney(input.amount)
  if (amount <= 0) throw new Error('Payment amount must be greater than zero.')

  const db = await getDb()
  const now = new Date().toISOString()
  let entry!: LedgerEntry

  await db.withTransactionAsync(async () => {
    const customer = await db.getFirstAsync<Customer>(
      'SELECT * FROM customers WHERE id = ?',
      input.customerId,
    )
    if (!customer) throw new Error('Select a valid customer.')

    const id = newId()
    const idempotencyKey = newId()
    entry = {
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

    await db.runAsync(
      'INSERT INTO ledger_entries (id, idempotencyKey, customerId, type, amount, items, note, createdAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      entry.id,
      entry.idempotencyKey,
      entry.customerId,
      entry.type,
      entry.amount,
      JSON.stringify([]),
      entry.note,
      entry.createdAt,
      entry.syncStatus,
    )

    const nextBalance = roundMoney(customer.balance - amount)
    await db.runAsync(
      'UPDATE customers SET balance = ?, updatedAt = ?, syncStatus = ? WHERE id = ?',
      nextBalance,
      now,
      'pending',
      customer.id,
    )

    await db.runAsync(
      'INSERT INTO sync_queue (idempotencyKey, entityType, entityId, mutationType, baseVersion, payload, createdAt, status, conflictData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      idempotencyKey,
      'ledger',
      id,
      'CASH_PAYMENT',
      customer.version,
      JSON.stringify({
        id,
        customerId: customer.id,
        amount,
        note: entry.note,
        createdAt: now,
      }),
      now,
      'pending',
      null,
    )

    await db.runAsync(
      'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      newId(),
      'CASH_PAYMENT',
      'ledger',
      id,
      `Cash payment ₹${amount.toFixed(2)} from ${customer.name}`,
      JSON.stringify({ balance: customer.balance }),
      JSON.stringify({ balance: nextBalance }),
      now,
      0,
    )
  })

  notifyDbChange()
  return entry
}
