import { useState, type FormEvent } from 'react'
import type { Product } from '../types/contract'

export default function Inventory() {
  const [name, setName] = useState('')
  const [sku, setSku] = useState('')
  const [unit, setUnit] = useState('kg')
  const [price, setPrice] = useState('')
  const [stockQty, setStockQty] = useState('')
  const [lowStockThreshold, setLowStockThreshold] = useState('5')
  const [products, setProducts] = useState<Product[]>([])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !sku.trim()) return

    const next: Product = {
      id: crypto.randomUUID(),
      name: name.trim(),
      sku: sku.trim(),
      unit: unit.trim() || 'pcs',
      price: Number(price) || 0,
      stockQty: Number(stockQty) || 0,
      lowStockThreshold: Number(lowStockThreshold) || 5,
      version: 1,
      updatedAt: new Date().toISOString(),
      syncStatus: 'pending',
    }
    setProducts((prev) => [next, ...prev])
    setName('')
    setSku('')
    setPrice('')
    setStockQty('')
  }

  return (
    <section className="space-y-6">
      <div className="border-b border-border pb-4">
        <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted">INVENTORY</p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
          Stock &amp; Low-Stock Alerts
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[0.85fr_1.15fr] gap-6">
        <form onSubmit={handleSubmit} className="border border-border bg-surface rounded-md p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-ink mb-1">Product Name</label>
            <input
              type="text"
              placeholder="Sona Masoori Rice"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink mb-1">SKU</label>
              <input
                type="text"
                placeholder="RICE-SM-01"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Unit</label>
              <input
                type="text"
                placeholder="kg"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Price (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Stock Qty</label>
              <input
                type="number"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Min Alert</label>
              <input
                type="number"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full min-h-10 px-3 bg-paper border border-border rounded-md text-sm font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full min-h-11 bg-accent text-white text-sm font-medium rounded-md hover:bg-[#BF3D0B] cursor-pointer"
          >
            Add Product
          </button>
        </form>

        <div className="border border-border bg-surface rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              STOCK CATALOG
            </span>
            <span className="font-mono text-xs text-muted">{products.length}</span>
          </div>
          {products.length === 0 ? (
            <p className="text-sm text-muted py-6">No products added yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {products.map((p) => (
                <li key={p.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium text-ink">{p.name}</p>
                    <p className="font-mono text-xs text-muted">
                      {p.sku} • ₹{p.price.toFixed(2)}/{p.unit}
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <p
                      className={`font-medium tabular-nums ${
                        p.stockQty <= p.lowStockThreshold ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      {p.stockQty} {p.unit}
                    </p>
                    <p className="text-xs text-muted">{p.syncStatus}</p>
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
