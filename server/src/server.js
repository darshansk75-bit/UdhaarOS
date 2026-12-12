import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import mongoose from 'mongoose'
import { ZodError } from 'zod'
import authRoutes from './routes/auth.js'
import healthRoutes from './routes/health.js'
import syncRoutes from './routes/sync.js'

const app = express()
const port = Number(process.env.PORT) || 5000

app.use(cors({ origin: process.env.CLIENT_ORIGIN || '*' }))
app.use(express.json({ limit: '2mb' }))

app.use('/api/health', healthRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/sync', syncRoutes)

app.use((err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: err.issues[0]?.message || 'Validation failed.',
      code: 'VALIDATION_ERROR',
    })
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      error: 'Invalid identifier format.',
      code: 'VALIDATION_ERROR',
    })
  }

  console.error(err)
  return res.status(500).json({
    error: 'Internal server error.',
    code: 'INTERNAL_ERROR',
  })
})

async function startServer() {
  const mongoUri = process.env.MONGODB_URI
  if (!mongoUri) {
    console.error('MONGODB_URI is missing in server/.env')
    process.exit(1)
  }

  await mongoose.connect(mongoUri)
  app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`)
  })
}

startServer().catch((err) => {
  console.error('Server startup failed:', err)
  process.exit(1)
})
