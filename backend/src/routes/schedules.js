import { Router } from 'express'
import pool from '../db.js'

const router = Router()
const CODE = /^[A-Z]{3}$/

// GET /api/schedules?from=DEL&to=BOM
// The timetable: which weekdays each flight operates, and between which dates.
router.get('/', async (req, res, next) => {
  try {
    const from = req.query.from ? String(req.query.from).toUpperCase() : null
    const to   = req.query.to   ? String(req.query.to).toUpperCase()   : null
    if ((from && !CODE.test(from)) || (to && !CODE.test(to))) {
      return res.status(400).json({ error: 'from/to must be 3-letter airport codes' })
    }
    const { rows } = await pool.query(
      `SELECT s.id, s.flight_number, s.origin, s.destination,
              to_char(s.departure_local, 'HH24:MI') AS departure_local,
              s.duration_minutes, s.days_of_week,
              to_char(s.valid_from, 'YYYY-MM-DD') AS valid_from,
              to_char(s.valid_to,   'YYYY-MM-DD') AS valid_to,
              s.aircraft_type, s.price_economy, s.price_business
       FROM flight_schedules s
       WHERE s.active
         AND ($1::text IS NULL OR s.origin = $1)
         AND ($2::text IS NULL OR s.destination = $2)
       ORDER BY s.origin, s.destination, s.departure_local`,
      [from, to]
    )
    res.json(rows)
  } catch (err) { next(err) }
})

// GET /api/schedules/fares?from=DEL&to=BOM&month=2026-12
// Cheapest economy fare per day (dates with no flight are simply missing). Feeds the date picker's `fares` prop.
router.get('/fares', async (req, res, next) => {
  try {
    const from = String(req.query.from || '').toUpperCase()
    const to   = String(req.query.to   || '').toUpperCase()
    const month = String(req.query.month || new Date().toISOString().slice(0, 7))
    if (!CODE.test(from) || !CODE.test(to) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({ error: 'Use from=DEL&to=BOM&month=YYYY-MM' })
    }
    const { rows } = await pool.query(
      `SELECT to_char((f.departure_time AT TIME ZONE a.timezone)::date, 'YYYY-MM-DD') AS day,
              MIN(f.price_economy) AS fare
       FROM flights f
       JOIN airports a ON a.code = f.origin
       WHERE f.origin = $1 AND f.destination = $2
         AND f.status <> 'cancelled' AND f.departure_time > NOW()
         AND (f.departure_time AT TIME ZONE a.timezone)::date >= to_date($3, 'YYYY-MM')
         AND (f.departure_time AT TIME ZONE a.timezone)::date <  (to_date($3, 'YYYY-MM') + INTERVAL '1 month')
       GROUP BY 1 ORDER BY 1`,
      [from, to, month]
    )
    res.json(Object.fromEntries(rows.map(r => [r.day, r.fare])))
  } catch (err) { next(err) }
})

export default router