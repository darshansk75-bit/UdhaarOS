import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/dexie'
import { upsertCustomerLocal } from '../db/mutations'

export default function Customers() {
  const customers = useLiveQuery(() => db.customers.orderBy('updatedAt').reverse().toArray(), [], [])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [creditLimit, setCreditLimit] = useState('5000')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !phone.trim()) {
      setError('Enter customer name and phone number.')
      return
    }
    try {
      await upsertCustomerLocal({
        name,
        phone,
        creditLimit: Number(creditLimit) || 5000,
      })
      setName('')
      setPhone('')
      setCreditLimit('5000')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer.')
    }
  }

  return (
    <section className="space-y-6">
      <div className="border-b border-border pb-4">
        <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted">CUSTOMERS</p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
          Khata &amp; Credit Limits
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[0.85fr_1.15fr] gap-6">
        <form onSubmit={handleSubmit} className="border border-border bg-surface rounded-md p-5 space-y-4">
          <div>
            <label htmlFor="cust-name" className="block text-xs font-medium text-ink mb-1">
              Customer Name
            </label>
            <input
              id="cust-name"
              type="text"
              placeholder="Ramesh Kumar"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-11 px-3 bg-paper border border-border rounded-md text-sm"
            />
          </div>
          <div>
            <label htmlFor="cust-phone" className="block text-xs font-medium text-ink mb-1">
              Phone
            </label>
            <input
              id="cust-phone"
              type="tel"
              placeholder="9876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-11 px-3 bg-paper border border-border rounded-md text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="cust-limit" className="block text-xs font-medium text-ink mb-1">
              Credit Limit (₹)
            </label>
            <input
              id="cust-limit"
              type="number"
              min="0"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              className="w-full min-h-11 px-3 bg-paper border border-border rounded-md text-sm font-mono"
            />
          </div>
          {error && (
            <p role="alert" className="text-xs text-accent">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="w-full min-h-11 bg-accent text-white text-sm font-medium rounded-md hover:bg-[#BF3D0B] cursor-pointer"
          >
            Add Customer
          </button>
        </form>

        <div className="border border-border bg-surface rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              CUSTOMER LEDGER
            </span>
            <span className="font-mono text-xs text-muted">{customers.length}</span>
          </div>
          {customers.length === 0 ? (
            <p className="text-sm text-muted py-6">No customers added yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {customers.map((c) => (
                <li key={c.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-ink">{c.name}</p>
                    <p className="font-mono text-xs text-muted">
                      {c.phone} • Limit ₹{c.creditLimit} • v{c.version}
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <p className="font-medium tabular-nums">₹{c.balance.toFixed(2)}</p>
                    <p className="text-xs text-muted">{c.syncStatus}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
