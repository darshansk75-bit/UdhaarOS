import { useState, type FormEvent } from 'react'
import type { LedgerEntry } from '../types/contract'

export default function Counter() {
  const [customerId, setCustomerId] = useState('')
  const [type, setType] = useState<'CREDIT_SALE' | 'CASH_PAYMENT'>('CREDIT_SALE')
  const [productName, setProductName] = useState('')
  const [qty, setQty] = useState('1')
  const [unitPrice, setUnitPrice] = useState('')
  const [cashAmount, setCashAmount] = useState('')
  const [note, setNote] = useState('')
  const [entries, setEntries] = useState<LedgerEntry[]>([])

  const computedTotal =
    type === 'CREDIT_SALE'
      ? Math.round((Number(qty) || 0) * (Number(unitPrice) || 0) * 100) / 100
      : Math.round((Number(cashAmount) || 0) * 100) / 100

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!customerId.trim() || computedTotal <= 0) return

    const id = crypto.randomUUID()
    const next: LedgerEntry = {
      id,
      idempotencyKey: crypto.randomUUID(),
      customerId: customerId.trim(),
      type,
      amount: computedTotal,
      items:
        type === 'CREDIT_SALE' && productName.trim()
          ? [
              {
                productId: 'local-item',
                productName: productName.trim(),
                qty: Number(qty) || 1,
                unitPrice: Number(unitPrice) || 0,
                lineTotal: computedTotal,
              },
            ]
          : [],
      note: note.trim(),
      createdAt: new Date().toISOString(),
      syncStatus: 'pending',
    }

    setEntries((prev) => [next, ...prev])
    setProductName('')
    setQty('1')
    setUnitPrice('')
    setCashAmount('')
    setNote('')
  }

  return (
    <section className="space-y-6">
      <div className="border-b border-border pb-4">
        <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted">COUNTER</p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
          Credit Sale &amp; Cash Payment
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-6">
        <form onSubmit={handleSubmit} className="border border-border bg-surface rounded-md p-5 space-y-4">
          <div className="grid grid-cols-2 p-1 bg-paper border border-border rounded-md">
            <button
              type="button"
              onClick={() => setType('CREDIT_SALE')}
              className={`min-h-10 text-xs font-mono uppercase rounded-[4px] cursor-pointer ${
                type === 'CREDIT_SALE' ? 'bg-ink text-paper' : 'text-muted'
              }`}
            >
              Credit Sale
            </button>
            <button
              type="button"
              onClick={() => setType('CASH_PAYMENT')}
              className={`min-h-10 text-xs font-mono uppercase rounded-[4px] cursor-pointer ${
                type === 'CASH_PAYMENT' ? 'bg-ink text-paper' : 'text-muted'
              }`}
            >
              Cash Payment
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1">Customer ID / Name</label>
            <input
              type="text"
              placeholder="e.g. Ramesh K."
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm"
            />
          </div>

          {type === 'CREDIT_SALE' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-ink mb-1">Product Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sona Masoori"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink mb-1">Unit Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
                  />
                </div>
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Amount Received (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={cashAmount}
                onChange={(e) => setCashAmount(e.target.value)}
                className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-ink mb-1">Note</label>
            <input
              type="text"
              placeholder="Optional note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm"
            />
          </div>

          <div className="pt-2 border-t border-border flex items-center justify-between font-mono text-sm">
            <span className="text-muted">TOTAL</span>
            <span className="font-semibold tabular-nums">₹{computedTotal.toFixed(2)}</span>
          </div>

          <button
            type="submit"
            className="w-full min-h-11 bg-accent text-white text-sm font-medium rounded-md hover:bg-[#BF3D0B] cursor-pointer"
          >
            {type === 'CREDIT_SALE' ? 'Record Credit Sale' : 'Record Cash Payment'}
          </button>
        </form>

        <div className="border border-border bg-surface rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              RECENT COUNTER ENTRIES
            </span>
            <span className="font-mono text-xs text-muted">{entries.length}</span>
          </div>
          {entries.length === 0 ? (
            <p className="text-sm text-muted py-6">No entries recorded yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {entries.map((entry) => (
                <li key={entry.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-ink">{entry.customerId}</p>
                    <p className="font-mono text-xs text-muted">
                      {entry.type} • {entry.syncStatus}
                    </p>
                  </div>
                  <span className="font-mono font-medium tabular-nums">
                    {entry.type === 'CREDIT_SALE' ? '+' : '-'}₹{entry.amount.toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
