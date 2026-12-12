import { formatINR, formatTime } from '../../lib/format'
import type { Customer, LedgerEntry } from '../../types/contract'

export function buildUpiDeepLink(input: {
  upiId: string
  shopName: string
  amount: number
  customerName: string
}): string {
  const params = new URLSearchParams({
    pa: input.upiId.trim(),
    pn: input.shopName.trim(),
    am: input.amount.toFixed(2),
    cu: 'INR',
    tn: `UdhaarOS-${input.customerName.trim()}`,
  })
  return `upi://pay?${params.toString()}`
}

export function buildReminderDraft(input: {
  shopName: string
  customer: Customer
  recentSales: LedgerEntry[]
  upiLink: string
  demoUpiUrl?: string
}): string {
  const creditLines = input.recentSales
    .filter((entry) => entry.type === 'CREDIT_SALE')
    .slice(0, 3)
    .map((entry) => {
      const itemsText =
        entry.items.length > 0
          ? entry.items.map((item) => `${item.productName} x${item.qty}`).join(', ')
          : entry.note || 'Credit purchase'
      return `- ${formatTime(entry.createdAt)}: ${itemsText} (${formatINR(entry.amount)})`
    })

  const lines = [
    `Namaste ${input.customer.name},`,
    `Payment reminder from ${input.shopName}.`,
    '',
    ...(creditLines.length > 0 ? ['Recent items:', ...creditLines, ''] : []),
    `Total balance due: ${formatINR(input.customer.balance)}`,
    `Pay via UPI: ${input.upiLink}`,
  ]

  if (input.demoUpiUrl?.trim()) {
    lines.push(`UPI Demo: ${input.demoUpiUrl.trim()}`)
  }

  return lines.join('\n')
}

export function buildWhatsAppShareUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '')
  const normalized = digits.length === 10 ? `91${digits}` : digits
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
}
