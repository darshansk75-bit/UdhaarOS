import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, MessageCircle, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { db } from '../../db/dexie'
import { formatINR } from '../../lib/format'
import { getMerchantProfile } from '../auth/authStore'
import { buildReminderDraft, buildUpiDeepLink, buildWhatsAppShareUrl } from './upiBuilder'
import type { Customer, LedgerEntry } from '../../types/contract'

interface ReminderModalProps {
  isOpen: boolean
  onClose: () => void
  customer: Customer
  recentSales: LedgerEntry[]
}

export default function ReminderModal({
  isOpen,
  onClose,
  customer,
  recentSales,
}: ReminderModalProps) {
  const [upiLink, setUpiLink] = useState('')
  const [draft, setDraft] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    let active = true

    const loadDraft = async () => {
      const [profile, demoUrlMeta] = await Promise.all([
        getMerchantProfile(),
        db.appMeta.get('lastSyncAt').catch(() => undefined),
      ])
      void demoUrlMeta
      const shopName = profile?.shopName || 'Shree Ganesh Kirana'
      const upiId = profile?.upiId || 'ganeshkirana@upi'
      const link = buildUpiDeepLink({
        upiId,
        shopName,
        amount: Math.max(0, customer.balance),
        customerName: customer.name,
      })
      const message = buildReminderDraft({
        shopName,
        customer,
        recentSales,
        upiLink: link,
      })
      if (active) {
        setUpiLink(link)
        setDraft(message)
        setCopied(false)
      }
    }

    void loadDraft()
    return () => {
      active = false
    }
  }, [isOpen, customer, recentSales])

  if (!isOpen) return null

  const handleCopy = async () => {
    await navigator.clipboard.writeText(draft)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Payment reminder"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
    >
      <div className="w-full max-w-lg bg-paper border border-border rounded-md overflow-hidden">
        <header className="px-5 py-4 bg-surface border-b border-border flex items-center justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              PAYMENT REMINDER
            </p>
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
              {customer.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-10 min-w-10 inline-flex items-center justify-center border border-border bg-paper rounded-md text-ink hover:border-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="p-5 space-y-4">
          <div className="border border-border bg-surface rounded-md p-4 flex flex-col sm:flex-row items-center gap-4">
            <div className="p-2 bg-white border border-border rounded-md shrink-0">
              <QRCodeSVG value={upiLink || 'upi://pay'} size={120} />
            </div>
            <div className="space-y-1 text-center sm:text-left">
              <p className="font-mono text-xs uppercase text-muted">OUTSTANDING BALANCE</p>
              <p className="font-mono text-2xl font-semibold tabular-nums text-ink">
                {formatINR(customer.balance)}
              </p>
              <p className="font-mono text-xs text-muted break-all">{customer.phone}</p>
            </div>
          </div>

          <div>
            <label htmlFor="reminder-draft" className="block text-xs font-medium text-ink mb-1">
              Editable Message Draft
            </label>
            <textarea
              id="reminder-draft"
              rows={6}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full p-3 bg-surface border border-border rounded-md text-xs font-mono text-ink"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-11 px-3 bg-surface border border-border text-ink text-xs font-mono uppercase rounded-md inline-flex items-center justify-center gap-1.5 hover:border-ink cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Message'}</span>
            </button>

            <a
              href={buildWhatsAppShareUrl(customer.phone, draft)}
              target="_blank"
              rel="noreferrer"
              className="min-h-11 px-3 bg-accent text-white text-xs font-mono uppercase rounded-md inline-flex items-center justify-center gap-1.5 hover:bg-[#BF3D0B]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Share on WhatsApp</span>
            </a>

            <a
              href={upiLink || '#'}
              className="min-h-11 px-3 bg-ink text-paper text-xs font-mono uppercase rounded-md inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open UPI Link</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
