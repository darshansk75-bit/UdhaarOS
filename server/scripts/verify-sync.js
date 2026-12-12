import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const BASE_URL = process.env.VERIFY_API_URL || 'http://localhost:5000/api'

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}

async function runCheck(num, label, fn) {
  try {
    await fn()
    console.log(`${num}. PASS — ${label}`)
  } catch (err) {
    console.error(`${num}. FAIL — ${label}: ${err instanceof Error ? err.message : String(err)}`)
    throw err
  }
}

async function main() {
  const runId = crypto.randomUUID().slice(0, 8)
  let tokenA = ''
  let tokenB = ''
  const customerId = crypto.randomUUID()
  const productId = crypto.randomUUID()
  const saleId = crypto.randomUUID()
  const saleIdempotencyKey = crypto.randomUUID()
  const salePayload = {
    id: saleId,
    customerId,
    amount: 120,
    items: [
      {
        productId,
        productName: 'Sona Masoori',
        qty: 2,
        unitPrice: 60,
        lineTotal: 120,
      },
    ],
    note: 'Verify credit sale',
    createdAt: new Date().toISOString(),
  }

  await runCheck(1, 'GET /api/health returns 200 and ok === true', async () => {
    const res = await request('/health')
    assert.equal(res.status, 200)
    assert.equal(res.data.ok, true)
  })

  await runCheck(2, 'GET /api/sync/pull without token returns 401 UNAUTHORIZED', async () => {
    const res = await request('/sync/pull')
    assert.equal(res.status, 401)
    assert.equal(res.data.code, 'UNAUTHORIZED')
  })

  await runCheck(3, 'Register Merchant A and Merchant B', async () => {
    const resA = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        shopName: `Verify Shop A ${runId}`,
        email: `verify-a-${runId}@example.com`,
        password: 'password123',
        upiId: `shopa-${runId}@upi`,
      }),
    })
    assert.equal(resA.status, 201)
    assert.ok(resA.data.token)
    tokenA = resA.data.token

    const resB = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        shopName: `Verify Shop B ${runId}`,
        email: `verify-b-${runId}@example.com`,
        password: 'password123',
        upiId: `shopb-${runId}@upi`,
      }),
    })
    assert.equal(resB.status, 201)
    assert.ok(resB.data.token)
    tokenB = resB.data.token
  })

  await runCheck(4, 'Push CUSTOMER_UPSERT and PRODUCT_UPSERT for Merchant A', async () => {
    const now = new Date().toISOString()
    const res = await request('/sync/push', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        mutations: [
          {
            idempotencyKey: crypto.randomUUID(),
            entityType: 'customer',
            entityId: customerId,
            mutationType: 'CUSTOMER_UPSERT',
            baseVersion: 0,
            payload: {
              id: customerId,
              name: 'Ramesh Test',
              phone: '9876543210',
              creditLimit: 5000,
              balance: 0,
            },
            createdAt: now,
          },
          {
            idempotencyKey: crypto.randomUUID(),
            entityType: 'product',
            entityId: productId,
            mutationType: 'PRODUCT_UPSERT',
            baseVersion: 0,
            payload: {
              id: productId,
              name: 'Sona Masoori',
              sku: `RICE-${runId}`,
              unit: 'kg',
              price: 60,
              stockQty: 10,
              lowStockThreshold: 5,
            },
            createdAt: now,
          },
        ],
        auditLogs: [],
      }),
    })
    assert.equal(res.status, 200)
    assert.equal(res.data.results.length, 2)
    assert.equal(res.data.results[0].status, 'applied')
    assert.equal(res.data.results[0].serverVersion, 1)
    assert.equal(res.data.results[1].status, 'applied')
    assert.equal(res.data.results[1].serverVersion, 1)
  })

  await runCheck(5, 'Push CREDIT_SALE + auditLog and verify pulled balance/stock', async () => {
    const now = new Date().toISOString()
    const pushRes = await request('/sync/push', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        mutations: [
          {
            idempotencyKey: saleIdempotencyKey,
            entityType: 'ledger',
            entityId: saleId,
            mutationType: 'CREDIT_SALE',
            baseVersion: 1,
            payload: salePayload,
            createdAt: now,
          },
        ],
        auditLogs: [
          {
            id: crypto.randomUUID(),
            action: 'CREDIT_SALE',
            entityType: 'ledger',
            entityId: saleId,
            summary: 'Credit sale ₹120 to Ramesh Test',
            before: { balance: 0 },
            after: { balance: 120 },
            timestamp: now,
          },
        ],
      }),
    })
    assert.equal(pushRes.status, 200)
    assert.equal(pushRes.data.results[0].status, 'applied')

    const pullRes = await request('/sync/pull', {
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    assert.equal(pullRes.status, 200)
    const customer = pullRes.data.customers.find((c) => c.id === customerId)
    const product = pullRes.data.products.find((p) => p.id === productId)
    assert.equal(customer?.balance, 120)
    assert.equal(product?.stockQty, 8)
    assert.ok(pullRes.data.auditLogs.length >= 1)
  })

  await runCheck(6, 'Idempotency replay returns duplicate_ignored with unchanged balance/stock', async () => {
    const replayRes = await request('/sync/push', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        mutations: [
          {
            idempotencyKey: saleIdempotencyKey,
            entityType: 'ledger',
            entityId: saleId,
            mutationType: 'CREDIT_SALE',
            baseVersion: 1,
            payload: salePayload,
            createdAt: new Date().toISOString(),
          },
        ],
        auditLogs: [],
      }),
    })
    assert.equal(replayRes.status, 200)
    assert.equal(replayRes.data.results[0].status, 'duplicate_ignored')

    const pullRes = await request('/sync/pull', {
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    const customer = pullRes.data.customers.find((c) => c.id === customerId)
    const product = pullRes.data.products.find((p) => p.id === productId)
    assert.equal(customer?.balance, 120)
    assert.equal(product?.stockQty, 8)
  })

  await runCheck(7, 'Simulate conflict, detect stale baseVersion, and resolve KEEP_LOCAL', async () => {
    const simRes = await request('/sync/simulate-conflict', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        entityType: 'customer',
        entityId: customerId,
        patch: { creditLimit: 9000 },
      }),
    })
    assert.equal(simRes.status, 200)
    assert.equal(simRes.data.serverSnapshot.creditLimit, 9000)

    const conflictKey = crypto.randomUUID()
    const conflictPush = await request('/sync/push', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        mutations: [
          {
            idempotencyKey: conflictKey,
            entityType: 'customer',
            entityId: customerId,
            mutationType: 'CUSTOMER_UPSERT',
            baseVersion: 1,
            payload: {
              id: customerId,
              name: 'Ramesh Test',
              phone: '9876543210',
              creditLimit: 7500,
            },
            createdAt: new Date().toISOString(),
          },
        ],
        auditLogs: [],
      }),
    })
    assert.equal(conflictPush.status, 200)
    const conflictItem = conflictPush.data.results[0]
    assert.equal(conflictItem.status, 'conflict')
    assert.equal(conflictItem.serverSnapshot.creditLimit, 9000)

    const resolveRes = await request('/sync/resolve', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        idempotencyKey: conflictKey,
        entityType: 'customer',
        entityId: customerId,
        resolution: 'KEEP_LOCAL',
        resolvedPayload: {
          name: 'Ramesh Test',
          phone: '9876543210',
          creditLimit: 7500,
        },
        serverVersion: conflictItem.serverVersion,
      }),
    })
    assert.equal(resolveRes.status, 200)
    assert.equal(resolveRes.data.status, 'resolved')

    const pullRes = await request('/sync/pull', {
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    const customer = pullRes.data.customers.find((c) => c.id === customerId)
    assert.equal(customer?.creditLimit, 7500)
  })

  await runCheck(8, 'Tenant isolation: Merchant B pull returns zero records', async () => {
    const pullRes = await request('/sync/pull', {
      headers: { Authorization: `Bearer ${tokenB}` },
    })
    assert.equal(pullRes.status, 200)
    assert.equal(pullRes.data.customers.length, 0)
    assert.equal(pullRes.data.products.length, 0)
    assert.equal(pullRes.data.ledgerEntries.length, 0)
  })
}

main()
  .then(() => process.exit(0))
  .catch(() => process.exit(1))
