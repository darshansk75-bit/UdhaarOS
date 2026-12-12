import mongoose from 'mongoose'

export function merchantContext(req, res, next) {
  const rawId =
    req.header('x-merchant-id') ||
    process.env.DEV_MERCHANT_ID ||
    '675a00000000000000000001'

  if (!mongoose.Types.ObjectId.isValid(rawId)) {
    return res.status(400).json({
      error: 'Invalid merchant identifier.',
      code: 'VALIDATION_ERROR',
    })
  }

  req.merchantId = new mongoose.Types.ObjectId(rawId)
  return next()
}
