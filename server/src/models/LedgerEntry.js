import mongoose from 'mongoose'

const ledgerItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    productName: { type: String, required: true },
    qty: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    lineTotal: { type: Number, required: true },
  },
  { _id: false },
)

const ledgerEntrySchema = new mongoose.Schema({
  merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
  clientId: { type: String, required: true },
  idempotencyKey: { type: String, required: true },
  customerId: { type: String, required: true },
  type: { type: String, enum: ['CREDIT_SALE', 'CASH_PAYMENT'], required: true },
  amount: { type: Number, required: true },
  items: { type: [ledgerItemSchema], default: [] },
  note: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
})

ledgerEntrySchema.index({ merchantId: 1, idempotencyKey: 1 }, { unique: true })

export const LedgerEntry = mongoose.model('LedgerEntry', ledgerEntrySchema)
