import mongoose from 'mongoose'

const processedMutationSchema = new mongoose.Schema({
  merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
  idempotencyKey: { type: String, required: true },
  mutationType: { type: String, required: true },
  resultStatus: { type: String, enum: ['applied', 'resolved'], required: true },
  processedAt: { type: Date, default: Date.now },
})

processedMutationSchema.index({ merchantId: 1, idempotencyKey: 1 }, { unique: true })

export const ProcessedMutation = mongoose.model('ProcessedMutation', processedMutationSchema)
