import { useEffect, useState, type FormEvent } from 'react'
import { Minus, Plus, Trash2, X } from 'lucide-react'
import { roundMoney } from '../../db/dexie'
import { recordCashPayment, recordCreditSale, upsertCustomer } from '../../db/mutations'
import { useCustomers, useProducts } from '../../db/queries'
import { formatINR } from '../../lib/format'
import VoiceEntryButton from '../voice/VoiceEntryButton'
import type { VoiceParseResult } from '../voice/voiceParser'

interface QuickBillModalProps {
  isOpen: boolean
  onClose: () => void
  defaultCustomerId?: string
  defaultMode?: 'CREDIT_SALE' | 'CASH_PAYMENT'
}

interface BillItemRow {
  productId: string
  qty: number
}

export default function QuickBillModal({
  isOpen,
  onClose,
  defaultCustomerId = '',
  defaultMode = 'CREDIT_SALE',
}: QuickBillModalProps) {
  const customers = useCustomers('')
  const products = useProducts('', false)

  const [mode, setMode] = useState<'CREDIT_SALE' | 'CASH_PAYMENT'>(defaultMode)
  const [customerId, setCustomerId] = useState(defaultCustomerId)
  const [items, setItems] = useState<BillItemRow[]>([{ productId: '', qty: 1 }])
  const [cashAmount, setCashAmount] = useState('')
  const [note, setNote] = useState('')
  const [showNewCustomer, setShowNewCustomer] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newLimit, setNewLimit] = useState('5000')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setMode(defaultMode)
      setCustomerId(defaultCustomerId)
      setItems([{ productId: '', qty: 1 }])
      setCashAmount('')
      setNote('')
      setError(null)
    }
  }, [isOpen, defaultCustomerId, defaultMode])

  if (!isOpen) return null

  const productMap = new Map(products.map((p) => [p.id, p]))
  const selectedCustomer = customers.find((c) => c.id === customerId)

  const grandTotal = roundMoney(
    items.reduce((sum, row) => {
      const product = productMap.get(row.productId)
      return sum + (product ? product.price * row.qty : 0)
    }, 0),
  )

  const handleVoiceParsed = (result: VoiceParseResult) => {
    if (result.customerId) setCustomerId(result.customerId)
    if (result.productId) {
      const matchedProduct = productMap.get(result.productId)
      const clampedQty = matchedProduct
        ? Math.max(1, Math.min(result.qty, Math.max(1, matchedProduct.stockQty)))
        : result.qty
      setItems([{ productId: result.productId, qty: clampedQty }])
    }
  }

  const handleCreateCustomer = async () => {
    setError(null)
    if (!newName.trim() || !newPhone.trim()) {
      setError('Enter customer name and phone.')
      return
    }
    const created = await upsertCustomer({
      name: newName,
      phone: newPhone,
      creditLimit: Number(newLimit) || 5000,
    })
    setCustomerId(created.id)
    setShowNewCustomer(false)
    setNewName('')
    setNewPhone('')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!customerId) {
      setError('Select a customer first.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'CREDIT_SALE') {
        const validItems = items.filter((row) => row.productId && row.qty > 0)
        await recordCreditSale({
          customerId,
          items: validItems,
          note,
        })
      } else {
        await recordCashPayment({
          customerId,
          amount: Number(cashAmount) || 0,
          note,
        })
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save entry.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick bill"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-paper border border-border rounded-md">
        <header className="px-5 py-4 bg-surface border-b border-border flex items-center justify-between sticky top-0 z-10">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              3-TAP COUNTER
            </p>
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">Quick Bill</h2>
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 p-1 bg-surface border border-border rounded-md">
            <button
              type="button"
              onClick={() => {
                setMode('CREDIT_SALE')
                setError(null)
              }}
              className={`min-h-10 text-xs font-mono uppercase rounded-[4px] cursor-pointer ${
                mode === 'CREDIT_SALE' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              Credit Sale (Udhaar)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('CASH_PAYMENT')
                setError(null)
              }}
              className={`min-h-10 text-xs font-mono uppercase rounded-[4px] cursor-pointer ${
                mode === 'CASH_PAYMENT' ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
              }`}
            >
              Cash Payment
            </button>
          </div>

          {mode === 'CREDIT_SALE' && (
            <VoiceEntryButton
              customers={customers}
              products={products}
              onParsed={handleVoiceParsed}
            />
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="qb-customer" className="text-xs font-medium text-ink">
                Customer
              </label>
              <button
                type="button"
                onClick={() => setShowNewCustomer((prev) => !prev)}
                className="text-xs font-mono text-accent hover:underline cursor-pointer"
              >
                {showNewCustomer ? 'Cancel' : '+ New Customer'}
              </button>
            </div>

            <select
              id="qb-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full min-h-11 px-3 bg-surface border border-border rounded-md text-sm"
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({formatINR(c.balance)})
                </option>
              ))}
            </select>

            {showNewCustomer && (
              <div className="border border-border bg-surface rounded-md p-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="min-h-10 px-3 bg-paper border border-border rounded-md text-sm"
                  />
                  <input
                    type="tel"
                    placeholder="Phone"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder="Credit Limit"
                    value={newLimit}
                    onChange={(e) => setNewLimit(e.target.value)}
                    className="flex-1 min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateCustomer()}
                    className="min-h-10 px-3 bg-ink text-paper text-xs font-mono uppercase rounded-md cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>

          {mode === 'CREDIT_SALE' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-ink">Items</span>
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, { productId: '', qty: 1 }])}
                  className="text-xs font-mono text-accent hover:underline cursor-pointer"
                >
                  + Add Item
                </button>
              </div>

              {items.map((row, index) => {
                const product = productMap.get(row.productId)
                const maxQty = product ? Math.max(1, product.stockQty) : 999
                const lineTotal = product ? roundMoney(product.price * row.qty) : 0

                return (
                  <div
                    key={index}
                    className="border border-border bg-surface rounded-md p-3 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <select
                        value={row.productId}
                        onChange={(e) => {
                          const nextId = e.target.value
                          setItems((prev) =>
                            prev.map((item, idx) =>
                              idx === index ? { ...item, productId: nextId, qty: 1 } : item,
                            ),
                          )
                        }}
                        className="flex-1 min-h-10 px-2.5 bg-paper border border-border rounded-md text-sm"
                      >
                        <option value="">Select product...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id} disabled={p.stockQty <= 0}>
                            {p.name} — {formatINR(p.price)} ({p.stockQty} {p.unit})
                          </option>
                        ))}
                      </select>

                      {items.length > 1 && (
                        <button
                          type="button"
                          aria-label="Remove item"
                          onClick={() =>
                            setItems((prev) => prev.filter((_, idx) => idx !== index))
                          }
                          className="min-h-10 min-w-10 inline-flex items-center justify-center border border-border rounded-md text-muted hover:text-accent cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center border border-border rounded-md bg-paper">
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((item, idx) =>
                                idx === index
                                  ? { ...item, qty: Math.max(1, item.qty - 1) }
                                  : item,
                              ),
                            )
                          }
                          className="min-h-9 min-w-9 inline-flex items-center justify-center text-ink cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-3 font-mono text-sm tabular-nums">{row.qty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((item, idx) =>
                                idx === index
                                  ? { ...item, qty: Math.min(maxQty, item.qty + 1) }
                                  : item,
                              ),
                            )
                          }
                          className="min-h-9 min-w-9 inline-flex items-center justify-center text-ink cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="font-mono text-sm font-medium tabular-nums">
                        {formatINR(lineTotal)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="qb-cash" className="text-xs font-medium text-ink">
                  Amount Received (₹)
                </label>
                {selectedCustomer && selectedCustomer.balance > 0 && (
                  <button
                    type="button"
                    onClick={() => setCashAmount(selectedCustomer.balance.toFixed(2))}
                    className="text-xs font-mono text-accent hover:underline cursor-pointer"
                  >
                    Full Balance ({formatINR(selectedCustomer.balance)})
                  </button>
                )}
              </div>
              <input
                id="qb-cash"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={cashAmount}
                onChange={(e) => setCashAmount(e.target.value)}
                className="w-full min-h-11 px-3 bg-surface border border-border rounded-md text-sm font-mono tabular-nums"
              />
            </div>
          )}

          <div>
            <label htmlFor="qb-note" className="block text-xs font-medium text-ink mb-1">
              Note
            </label>
            <input
              id="qb-note"
              type="text"
              placeholder="Optional short note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-11 px-3 bg-surface border border-border rounded-md text-sm"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-accent">
              {error}
            </p>
          )}

          {mode === 'CREDIT_SALE' && (
            <div className="border-t border-border pt-3 flex items-center justify-between font-mono">
              <span className="text-xs uppercase text-muted">Grand Total</span>
              <span className="text-lg font-semibold tabular-nums">{formatINR(grandTotal)}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-11 bg-accent text-white text-sm font-medium rounded-md hover:bg-[#BF3D0B] disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? 'Saving...'
              : mode === 'CREDIT_SALE'
                ? 'Record Credit Sale'
                : 'Record Cash Payment'}
          </button>
        </form>
      </div>
    </div>
  )
}
