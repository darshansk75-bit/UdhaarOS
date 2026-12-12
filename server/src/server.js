import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import mongoose from 'mongoose'
import authRoutes from './routes/auth.js'

const app = express()
const port = Number(process.env.PORT) || 5000
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

app.use(cors({ origin: clientOrigin, credentials: true }))
app.use(express.json())

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() })
})

app.use('/api/auth', authRoutes)

async function startServer() {
  const mongoUri = process.env.MONGODB_URI
  if (!mongoUri) {
    console.error('MONGODB_URI is missing in server/.env')
    process.exit(1)
  }

  await mongoose.connect(mongoUri)
  console.log('Connected to MongoDB')

  app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`)
  })
}

startServer().catch((err) => {
  console.error('Server startup failed:', err)
  process.exit(1)
})
