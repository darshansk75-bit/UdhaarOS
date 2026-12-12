import { useLiveQuery } from 'dexie-react-hooks'
import { db, roundMoney } from './dexie'
import type { AuditAction } from '../types/contract'

export function useDashboardStats() {
  return useLiveQuery(
    async () => {
      const [customers, products, entries, pendingSyncCount, conflictCount] = await Promise.all([
        db.customers.toArray(),
        db.products.toArray(),
        db.ledgerEntries.toArray(),
        db.syncQueue.where('status').equals('pending').count(),
        db.syncQueue.where('status').equals('conflict').count(),
      ])

      const now = new Date()
      const todayPrefix = now.toISOString().slice(0, 10)
      const monthPrefix = now.toISOString().slice(0, 7)

      let totalReceivable = 0
      for (const customer of customers) {
        if (customer.balance > 0) totalReceivable += customer.balance
      }

      let todayCredit = 0
      let todayCash = 0
      let monthCredit = 0
      let monthCash = 0

      for (const entry of entries) {
        const isToday = entry.createdAt.startsWith(todayPrefix)
        const isMonth = entry.createdAt.startsWith(monthPrefix)
        if (entry.type === 'CREDIT_SALE') {
          if (isToday) todayCredit += entry.amount
          if (isMonth) monthCredit += entry.amount
        } else {
          if (isToday) todayCash += entry.amount
          if (isMonth) monthCash += entry.amount
        }
      }

      const lowStockProducts = products.filter((p) => p.stockQty <= p.lowStockThreshold)

      return {
        totalReceivable: roundMoney(totalReceivable),
        todayCredit: roundMoney(todayCredit),
        todayCash: roundMoney(todayCash),
        monthCredit: roundMoney(monthCredit),
        monthCash: roundMoney(monthCash),
        lowStockProducts,
        pendingSyncCount,
        conflictCount,
      }
    },
    [],
    {
      totalReceivable: 0,
      todayCredit: 0,
      todayCash: 0,
      monthCredit: 0,
      monthCash: 0,
      lowStockProducts: [],
      pendingSyncCount: 0,
      conflictCount: 0,
    },
  )
}

export function useCustomers(search: string) {
  const term = search.trim().toLowerCase()
  return useLiveQuery(
    async () => {
      const all = await db.customers.toArray()
      const filtered = term
        ? all.filter(
            (c) =>
              c.name.toLowerCase().includes(term) || c.phone.toLowerCase().includes(term),
          )
        : all
      return filtered.sort((a, b) => b.balance - a.balance)
    },
    [term],
    [],
  )
}

export function useCustomerDetail(customerId: string) {
  return useLiveQuery(
    async () => {
      const [customer, entries] = await Promise.all([
        db.customers.get(customerId),
        db.ledgerEntries.where('customerId').equals(customerId).toArray(),
      ])
      entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      return { customer: customer ?? null, entries }
    },
    [customerId],
    { customer: null, entries: [] },
  )
}

export function useProducts(search: string, lowStockOnly: boolean) {
  const term = search.trim().toLowerCase()
  return useLiveQuery(
    async () => {
      const all = await db.products.toArray()
      return all.filter((p) => {
        if (lowStockOnly && p.stockQty > p.lowStockThreshold) return false
        if (!term) return true
        return p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term)
      })
    },
    [term, lowStockOnly],
    [],
  )
}

export function useAuditLogs(actionFilter: AuditAction | 'ALL') {
  return useLiveQuery(
    async () => {
      const logs =
        actionFilter === 'ALL'
          ? await db.auditLogs.toArray()
          : await db.auditLogs.where('action').equals(actionFilter).toArray()
      return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    },
    [actionFilter],
    [],
  )
}
