import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import pool from './db.js'
import { initSchema } from './schema.js'
import { seedData, extendFlights } from './seed.js'
import flightsRouter from './routes/flights.js'
import seatsRouter from './routes/seats.js'
import bookingsRouter from './routes/bookings.js'
import holdsRouter from './routes/holds.js'
import addonsRouter from './routes/addons.js'
import schedulesRouter from './routes/schedules.js'

const app = express()
const PORT = process.env.PORT || 8000

app.use(cors({ origin: /^http:\/\/localhost:\d+$/ }))
app.use(express.json())

app.use('/api/flights',  flightsRouter)
app.use('/api/flights',  seatsRouter)
app.use('/api/bookings', bookingsRouter)
app.use('/api/holds',    holdsRouter)
app.use('/api/addons',   addonsRouter)
app.use('/api/schedules', schedulesRouter)

app.get('/health', (_req, res) =>
  res.json({ status: 'ok', service: 'flight-ticketing-api', version: '1.0.0', db: 'postgresql' })
)

async function start() {
  try {
    await pool.query('SELECT 1')
    console.log('  ✓  Connected to PostgreSQL')
    await initSchema()
    console.log('  ✓  Schema ready')
    await seedData()
    // keep the bookable window rolling forward (today + FLIGHT_HORIZON_DAYS) without a restart
    setInterval(() => extendFlights().catch(e => console.error('extendFlights failed:', e.message)),
                6 * 60 * 60 * 1000).unref()
    app.listen(PORT, () => {
      console.log(`\n  ✈  Flight Ticketing API`)
      console.log(`     http://localhost:${PORT}`)
      console.log(`     GET /health  |  GET /api/flights/search  |  POST /api/bookings\n`)
    })
  } catch (err) {
    console.error('\n  Failed to start:', err.message)
    process.exit(1)
  }
}

start()