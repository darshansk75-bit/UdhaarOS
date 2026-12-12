import { getDb, newId, notifyDbChange } from './sqlite'
import type { Customer, LedgerEntry, Product } from '../types/contract'

export async function clearLocalDatabase(): Promise<void> {
  const db = await getDb()
  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM customers;
      DELETE FROM products;
      DELETE FROM ledger_entries;
      DELETE FROM sync_queue;
      DELETE FROM audit_logs;
    `)
  })
  notifyDbChange()
}

export async function seedSampleKiranaStore(): Promise<void> {
  const db = await getDb()
  const now = new Date()
  const todayIso = now.toISOString()
  const earlierIso = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString()

  const customers: Customer[] = [
    {
      id: newId(),
      name: 'Ramesh Kulkarni',
      phone: '9845123401',
      balance: 840,
      creditLimit: 5000,
      version: 0,
      updatedAt: todayIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Basavaraj Patil',
      phone: '9845123402',
      balance: 420,
      creditLimit: 4000,
      version: 0,
      updatedAt: todayIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Lakshmi Angadi',
      phone: '9845123403',
      balance: 265,
      creditLimit: 3000,
      version: 0,
      updatedAt: earlierIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Sharanappa Gouda',
      phone: '9845123404',
      balance: 0,
      creditLimit: 5000,
      version: 0,
      updatedAt: earlierIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Meenakshi Desai',
      phone: '9845123405',
      balance: 590,
      creditLimit: 6000,
      version: 0,
      updatedAt: earlierIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Iranna Hiremath',
      phone: '9845123406',
      balance: 150,
      creditLimit: 2500,
      version: 0,
      updatedAt: earlierIso,
      syncStatus: 'pending',
    },
  ]

  const products: Product[] = [
    {
      id: newId(),
      name: 'Sona Masoori Rice',
      sku: 'HBL-RICE-01',
      unit: 'kg',
      price: 62,
      stockQty: 45,
      lowStockThreshold: 10,
      version: 0,
      updatedAt: todayIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Byadgi Chilli Powder',
      sku: 'HBL-CHIL-02',
      unit: 'pkt',
      price: 85,
      stockQty: 3,
      lowStockThreshold: 5,
      version: 0,
      updatedAt: todayIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Toor Dal Unpolished',
      sku: 'HBL-DAL-03',
      unit: 'kg',
      price: 155,
      stockQty: 18,
      lowStockThreshold: 5,
      version: 0,
      updatedAt: todayIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Sunflower Cooking Oil',
      sku: 'HBL-OIL-04',
      unit: 'L',
      price: 140,
      stockQty: 4,
      lowStockThreshold: 6,
      version: 0,
      updatedAt: todayIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Jaggery Cube Block',
      sku: 'HBL-JAG-05',
      unit: 'kg',
      price: 68,
      stockQty: 22,
      lowStockThreshold: 5,
      version: 0,
      updatedAt: earlierIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      name: 'Nandini GoodLife Milk',
      sku: 'HBL-MLK-06',
      unit: 'L',
      price: 54,
      stockQty: 16,
      lowStockThreshold: 5,
      version: 0,
      updatedAt: earlierIso,
      syncStatus: 'pending',
    },
  ]

  const entries: LedgerEntry[] = [
    {
      id: newId(),
      idempotencyKey: newId(),
      customerId: customers[0].id,
      type: 'CREDIT_SALE',
      amount: 310,
      items: [
        {
          productId: products[0].id,
          productName: products[0].name,
          qty: 5,
          unitPrice: products[0].price,
          lineTotal: 310,
        },
      ],
      note: 'Morning ration',
      createdAt: todayIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      idempotencyKey: newId(),
      customerId: customers[1].id,
      type: 'CREDIT_SALE',
      amount: 420,
      items: [
        {
          productId: products[3].id,
          productName: products[3].name,
          qty: 3,
          unitPrice: products[3].price,
          lineTotal: 420,
        },
      ],
      note: 'Cooking oil 3L',
      createdAt: todayIso,
      syncStatus: 'pending',
    },
    {
      id: newId(),
      idempotencyKey: newId(),
      customerId: customers[3].id,
      type: 'CASH_PAYMENT',
      amount: 500,
      items: [],
      note: 'Weekly settlement',
      createdAt: todayIso,
      syncStatus: 'pending',
    },
  ]

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM customers;
      DELETE FROM products;
      DELETE FROM ledger_entries;
      DELETE FROM sync_queue;
      DELETE FROM audit_logs;
    `)

    for (const c of customers) {
      await db.runAsync(
        'INSERT INTO customers (id, name, phone, balance, creditLimit, version, updatedAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        c.id,
        c.name,
        c.phone,
        c.balance,
        c.creditLimit,
        c.version,
        c.updatedAt,
        c.syncStatus,
      )
      await db.runAsync(
        'INSERT INTO sync_queue (idempotencyKey, entityType, entityId, mutationType, baseVersion, payload, createdAt, status, conflictData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        newId(),
        'customer',
        c.id,
        'CUSTOMER_UPSERT',
        0,
        JSON.stringify({
          id: c.id,
          name: c.name,
          phone: c.phone,
          creditLimit: c.creditLimit,
          balance: c.balance,
        }),
        c.updatedAt,
        'pending',
        null,
      )
    }

    for (const p of products) {
      await db.runAsync(
        'INSERT INTO products (id, name, sku, unit, price, stockQty, lowStockThreshold, version, updatedAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        p.id,
        p.name,
        p.sku,
        p.unit,
        p.price,
        p.stockQty,
        p.lowStockThreshold,
        p.version,
        p.updatedAt,
        p.syncStatus,
      )
      await db.runAsync(
        'INSERT INTO sync_queue (idempotencyKey, entityType, entityId, mutationType, baseVersion, payload, createdAt, status, conflictData) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        newId(),
        'product',
        p.id,
        'PRODUCT_UPSERT',
        0,
        JSON.stringify({
          id: p.id,
          name: p.name,
          sku: p.sku,
          unit: p.unit,
          price: p.price,
          stockQty: p.stockQty,
          lowStockThreshold: p.lowStockThreshold,
        }),
        p.updatedAt,
        'pending',
        null,
      )
    }

    for (const e of entries) {
      await db.runAsync(
        'INSERT INTO ledger_entries (id, idempotencyKey, customerId, type, amount, items, note, createdAt, syncStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        e.id,
        e.idempotencyKey,
        e.customerId,
        e.type,
        e.amount,
        JSON.stringify(e.items),
        e.note,
        e.createdAt,
        e.syncStatus,
      )
      await db.runAsync(
        'INSERT INTO audit_logs (id, action, entityType, entityId, summary, before, after, timestamp, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        newId(),
        e.type,
        'ledger',
        e.id,
        `${e.type === 'CREDIT_SALE' ? 'Credit sale' : 'Cash payment'} ₹${e.amount.toFixed(2)}`,
        null,
        JSON.stringify({ amount: e.amount, customerId: e.customerId }),
        e.createdAt,
        0,
      )
    }
  })

  notifyDbChange()
}
