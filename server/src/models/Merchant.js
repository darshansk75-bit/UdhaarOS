import mongoose from 'mongoose'

const merchantSchema = new mongoose.Schema({
  shopName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  upiId: { type: String, required: true, default: '' },
  googleId: { type: String, default: undefined },
  createdAt: { type: Date, default: Date.now },
})

export const Merchant = mongoose.model('Merchant', merchantSchema)
