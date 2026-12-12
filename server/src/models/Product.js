import mongoose from 'mongoose'

const productSchema = new mongoose.Schema({
  merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
  clientId: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  sku: { type: String, default: '' },
  unit: { type: String, default: 'pcs' },
  price: { type: Number, required: true },
  stockQty: { type: Number, required: true },
  lowStockThreshold: { type: Number, default: 5 },
  version: { type: Number, default: 1 },
  updatedAt: { type: Date, default: Date.now },
})

productSchema.index({ merchantId: 1, clientId: 1 }, { unique: true })

export const Product = mongoose.model('Product', productSchema)
