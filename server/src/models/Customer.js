import mongoose from 'mongoose'

const customerSchema = new mongoose.Schema({
  merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
  clientId: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, default: '' },
  balance: { type: Number, default: 0 },
  creditLimit: { type: Number, default: 5000 },
  version: { type: Number, default: 1 },
  updatedAt: { type: Date, default: Date.now },
})

customerSchema.index({ merchantId: 1, clientId: 1 }, { unique: true })

export const Customer = mongoose.model('Customer', customerSchema)
