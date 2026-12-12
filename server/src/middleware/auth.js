import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'

export function auth(req, res, next) {
  const header = req.header('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''

  if (!token) {
    return res.status(401).json({
      error: 'Authentication required.',
      code: 'UNAUTHORIZED',
    })
  }

  try {
    const secret = process.env.JWT_SECRET
    if (!secret) {
      return res.status(500).json({
        error: 'Server authentication is not configured.',
        code: 'INTERNAL_ERROR',
      })
    }
    const decoded = jwt.verify(token, secret)
    const merchantId =
      typeof decoded === 'object' && decoded !== null && 'merchantId' in decoded
        ? String(decoded.merchantId)
        : ''

    if (!mongoose.Types.ObjectId.isValid(merchantId)) {
      return res.status(401).json({
        error: 'Authentication required.',
        code: 'UNAUTHORIZED',
      })
    }

    req.merchantId = new mongoose.Types.ObjectId(merchantId)
    return next()
  } catch {
    return res.status(401).json({
      error: 'Authentication required.',
      code: 'UNAUTHORIZED',
    })
  }
}
