import express from 'express'
import { z } from 'zod'
import { merchantContext } from '../middleware/merchantContext.js'
import { AuditLog } from '../models/AuditLog.js'
import { Customer } from '../models/Customer.js'
import { LedgerEntry } from '../models/LedgerEntry.js'
import { ProcessedMutation } from '../models/ProcessedMutation.js'
import { Product } from '../models/Product.js'

const router = express.Router()
router.use(merchantContext)

const roundMoney = (value) => Math.round(Number(value) * 100) / 100

function stripDoc(doc) {
  const raw = typeof doc?.toObject === 'function' ? doc.toObject() : { ...doc }
  const { _id, __v, merchantId, clientId, ...rest } = raw
  return clientId ? { id: clientId, ...rest } : rest
}

const mutationSchema = z.object({
  idempotencyKey: z.string().min(1),
  entityType: z.enum(['customer', 'product', 'ledger']),
  entityId: z.string().min(1),
  mutationType: z.enum([
    'CUSTOMER_UPSERT',
    'PRODUCT_UPSERT',
    'STOCK_ADJUST',
    'CREDIT_SALE',
    'CASH_PAYMENT',
  ]),
  baseVersion: z.number().int().min(0),
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.string().min(1),
})

const auditLogSchema = z.object({
  id: z.string().min(1),
  action: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  summary: z.string().min(1),
  before: z.record(z.string(), z.unknown()).nullable().optional(),
  after: z.record(z.string(), z.unknown()).nullable().optional(),
  timestamp: z.string().min(1),
})

const pushSchema = z.object({
  mutations: z.array(mutationSchema).default([]),
  auditLogs: z.array(auditLogSchema).default([]),
})

const resolveSchema = z.object({
  idempotencyKey: z.string().min(1),
  entityType: z.enum(['customer', 'product']),
  entityId: z.string().min(1),
  resolution: z.enum(['KEEP_LOCAL', 'KEEP_SERVER']),
  resolvedPayload: z.record(z.string(), z.unknown()),
  serverVersion: z.number().int().min(1),
})

const simulateConflictSchema = z.object({
  entityType: z.enum(['customer', 'product']),
  entityId: z.string().min(1),
  patch: z.record(z.string(), z.unknown()),
})

router.post('/push', async (req, res, next) => {
  try {
    const { mutations, auditLogs } = pushSchema.parse(req.body)
    const merchantId = req.merchantId
    const sorted = [...mutations].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    )

    const results = []

    for (const mutation of sorted) {
      const existingProcessed = await ProcessedMutation.findOne({
        merchantId,
        idempotencyKey: mutation.idempotencyKey,
      }).lean()

      if (existingProcessed) {
        results.push({
          idempotencyKey: mutation.idempotencyKey,
          status: 'duplicate_ignored',
        })
        continue
      }

      const payload = mutation.payload
      let serverVersion = 1

      if (mutation.mutationType === 'CUSTOMER_UPSERT') {
        const existing = await Customer.findOne({ merchantId, clientId: mutation.entityId })
        if (!existing) {
          const created = await Customer.create({
            merchantId,
            clientId: mutation.entityId,
            name: String(payload.name || ''),
            phone: String(payload.phone || ''),
            balance: roundMoney(payload.balance ?? 0),
            creditLimit: roundMoney(payload.creditLimit ?? 5000),
            version: 1,
            updatedAt: new Date(),
          })
          serverVersion = created.version
        } else if (mutation.baseVersion !== existing.version) {
          results.push({
            idempotencyKey: mutation.idempotencyKey,
            status: 'conflict',
            serverVersion: existing.version,
            serverSnapshot: stripDoc(existing),
            reason: `Version mismatch: client baseVersion ${mutation.baseVersion} != server version ${existing.version}`,
          })
          continue
        } else {
          const updated = await Customer.findOneAndUpdate(
            { merchantId, clientId: mutation.entityId },
            {
              $set: {
                name: String(payload.name ?? existing.name),
                phone: String(payload.phone ?? existing.phone),
                creditLimit: roundMoney(payload.creditLimit ?? existing.creditLimit),
                ...(payload.balance !== undefined ? { balance: roundMoney(payload.balance) } : {}),
                updatedAt: new Date(),
              },
              $inc: { version: 1 },
            },
            { new: true },
          )
          serverVersion = updated.version
        }
      } else if (mutation.mutationType === 'PRODUCT_UPSERT') {
        const existing = await Product.findOne({ merchantId, clientId: mutation.entityId })
        if (!existing) {
          const created = await Product.create({
            merchantId,
            clientId: mutation.entityId,
            name: String(payload.name || ''),
            sku: String(payload.sku || ''),
            unit: String(payload.unit || 'pcs'),
            price: roundMoney(payload.price ?? 0),
            stockQty: Number(payload.stockQty ?? 0),
            lowStockThreshold: Number(payload.lowStockThreshold ?? 5),
            version: 1,
            updatedAt: new Date(),
          })
          serverVersion = created.version
        } else if (mutation.baseVersion !== existing.version) {
          results.push({
            idempotencyKey: mutation.idempotencyKey,
            status: 'conflict',
            serverVersion: existing.version,
            serverSnapshot: stripDoc(existing),
            reason: `Version mismatch: client baseVersion ${mutation.baseVersion} != server version ${existing.version}`,
          })
          continue
        } else {
          const updated = await Product.findOneAndUpdate(
            { merchantId, clientId: mutation.entityId },
            {
              $set: {
                name: String(payload.name ?? existing.name),
                sku: String(payload.sku ?? existing.sku),
                unit: String(payload.unit ?? existing.unit),
                price: roundMoney(payload.price ?? existing.price),
                stockQty: Number(payload.stockQty ?? existing.stockQty),
                lowStockThreshold: Number(payload.lowStockThreshold ?? existing.lowStockThreshold),
                updatedAt: new Date(),
              },
              $inc: { version: 1 },
            },
            { new: true },
          )
          serverVersion = updated.version
        }
      } else if (mutation.mutationType === 'CREDIT_SALE') {
        const amount = roundMoney(payload.amount ?? 0)
        const items = Array.isArray(payload.items) ? payload.items : []
        await LedgerEntry.create({
          merchantId,
          clientId: String(payload.id || mutation.entityId),
          idempotencyKey: mutation.idempotencyKey,
          customerId: String(payload.customerId || ''),
          type: 'CREDIT_SALE',
          amount,
          items,
          note: String(payload.note || ''),
          createdAt: new Date(String(payload.createdAt || mutation.createdAt)),
        })

        const updatedCustomer = await Customer.findOneAndUpdate(
          { merchantId, clientId: String(payload.customerId || '') },
          { $inc: { balance: amount, version: 1 }, $set: { updatedAt: new Date() } },
          { new: true },
        )

        for (const item of items) {
          await Product.findOneAndUpdate(
            { merchantId, clientId: String(item.productId) },
            { $inc: { stockQty: -Number(item.qty || 0), version: 1 }, $set: { updatedAt: new Date() } },
          )
        }

        serverVersion = updatedCustomer?.version ?? 1
      } else if (mutation.mutationType === 'CASH_PAYMENT') {
        const amount = roundMoney(payload.amount ?? 0)
        await LedgerEntry.create({
          merchantId,
          clientId: String(payload.id || mutation.entityId),
          idempotencyKey: mutation.idempotencyKey,
          customerId: String(payload.customerId || ''),
          type: 'CASH_PAYMENT',
          amount,
          items: [],
          note: String(payload.note || ''),
          createdAt: new Date(String(payload.createdAt || mutation.createdAt)),
        })

        const updatedCustomer = await Customer.findOneAndUpdate(
          { merchantId, clientId: String(payload.customerId || '') },
          { $inc: { balance: -amount, version: 1 }, $set: { updatedAt: new Date() } },
          { new: true },
        )

        serverVersion = updatedCustomer?.version ?? 1
      } else if (mutation.mutationType === 'STOCK_ADJUST') {
        const updatedProduct = await Product.findOneAndUpdate(
          { merchantId, clientId: String(payload.productId || mutation.entityId) },
          { $inc: { stockQty: Number(payload.deltaQty || 0), version: 1 }, $set: { updatedAt: new Date() } },
          { new: true },
        )

        serverVersion = updatedProduct?.version ?? 1
      }

      await ProcessedMutation.create({
        merchantId,
        idempotencyKey: mutation.idempotencyKey,
        mutationType: mutation.mutationType,
        resultStatus: 'applied',
        processedAt: new Date(),
      })

      results.push({
        idempotencyKey: mutation.idempotencyKey,
        status: 'applied',
        serverVersion,
      })
    }

    if (auditLogs.length > 0) {
      await AuditLog.bulkWrite(
        auditLogs.map((log) => ({
          updateOne: {
            filter: { merchantId, clientId: log.id },
            update: {
              $setOnInsert: {
                merchantId,
                clientId: log.id,
                action: log.action,
                entityType: log.entityType,
                entityId: log.entityId,
                summary: log.summary,
                before: log.before ?? null,
                after: log.after ?? null,
                timestamp: new Date(log.timestamp),
              },
            },
            upsert: true,
          },
        })),
      )
    }

    res.json({
      results,
      syncedAuditIds: auditLogs.map((log) => log.id),
    })
  } catch (err) {
    next(err)
  }
})

router.get('/pull', async (req, res, next) => {
  try {
    const merchantId = req.merchantId
    const sinceParam = typeof req.query.since === 'string' ? req.query.since : undefined
    let sinceDate = null

    if (sinceParam) {
      const parsed = Date.parse(sinceParam)
      if (Number.isNaN(parsed)) {
        return res.status(400).json({
          error: 'Invalid since timestamp.',
          code: 'VALIDATION_ERROR',
        })
      }
      sinceDate = new Date(parsed)
    }

    const updatedFilter = sinceDate ? { merchantId, updatedAt: { $gte: sinceDate } } : { merchantId }
    const createdFilter = sinceDate ? { merchantId, createdAt: { $gte: sinceDate } } : { merchantId }
    const timestampFilter = sinceDate ? { merchantId, timestamp: { $gte: sinceDate } } : { merchantId }

    const [customers, products, ledgerEntries, auditLogs] = await Promise.all([
      Customer.find(updatedFilter).lean(),
      Product.find(updatedFilter).lean(),
      LedgerEntry.find(createdFilter).lean(),
      AuditLog.find(timestampFilter).lean(),
    ])

    res.json({
      customers: customers.map(stripDoc),
      products: products.map(stripDoc),
      ledgerEntries: ledgerEntries.map(stripDoc),
      auditLogs: auditLogs.map(stripDoc),
      serverTime: new Date().toISOString(),
    })
  } catch (err) {
    next(err)
  }
})

router.post('/resolve', async (req, res, next) => {
  try {
    const { idempotencyKey, entityType, entityId, resolution, resolvedPayload, serverVersion } =
      resolveSchema.parse(req.body)
    const merchantId = req.merchantId
    const Model = entityType === 'customer' ? Customer : Product

    const doc =
      resolution === 'KEEP_LOCAL'
        ? await Model.findOneAndUpdate(
            { merchantId, clientId: entityId },
            { $set: { ...resolvedPayload, version: serverVersion + 1, updatedAt: new Date() } },
            { new: true },
          )
        : await Model.findOne({ merchantId, clientId: entityId })

    if (!doc) {
      return res.status(404).json({
        error: 'Target record not found.',
        code: 'NOT_FOUND',
      })
    }

    await ProcessedMutation.findOneAndUpdate(
      { merchantId, idempotencyKey },
      {
        $set: {
          mutationType: entityType === 'customer' ? 'CUSTOMER_UPSERT' : 'PRODUCT_UPSERT',
          resultStatus: 'resolved',
          processedAt: new Date(),
        },
      },
      { upsert: true },
    )

    res.json({
      status: 'resolved',
      serverVersion: doc.version,
      record: stripDoc(doc),
    })
  } catch (err) {
    next(err)
  }
})

router.post('/simulate-conflict', async (req, res, next) => {
  try {
    const { entityType, entityId, patch } = simulateConflictSchema.parse(req.body)
    const merchantId = req.merchantId
    const Model = entityType === 'customer' ? Customer : Product

    const doc = await Model.findOneAndUpdate(
      { merchantId, clientId: entityId },
      { $set: { ...patch, updatedAt: new Date() }, $inc: { version: 1 } },
      { new: true },
    )

    if (!doc) {
      return res.status(404).json({
        error: 'Target record not found.',
        code: 'NOT_FOUND',
      })
    }

    res.json({
      status: 'mutated_on_server',
      serverVersion: doc.version,
      serverSnapshot: stripDoc(doc),
    })
  } catch (err) {
    next(err)
  }
})

export default router
