import mongoose from 'mongoose'

const auditLogSchema = new mongoose.Schema({
  merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Merchant', required: true, index: true },
  clientId: { type: String, required: true },
  action: { type: String, required: true },
  entityType: { type: String, required: true },
  entityId: { type: String, required: true },
  summary: { type: String, required: true },
  before: { type: mongoose.Schema.Types.Mixed, default: null },
  after: { type: mongoose.Schema.Types.Mixed, default: null },
  timestamp: { type: Date, default: Date.now },
})

auditLogSchema.index({ merchantId: 1, clientId: 1 }, { unique: true })

export const AuditLog = mongoose.model('AuditLog', auditLogSchema)
