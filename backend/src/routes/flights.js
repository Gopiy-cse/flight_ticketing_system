import { Router } from 'express'
import pool from '../db.js'
import { SEAT_COLUMNS } from './seats.js'
import { withSeatInfo } from '../cabin.js'

const router = Router()

const FREE = "s.status='available' AND (s.held_until IS NULL OR s.held_until <= NOW())"

router.get('/search', async (req, res) => {
  try {
    const { from, to, date, passengers = '1' } = req.query
    if (!from || !to || !date)
      return res.status(400).json({ detail: 'from, to, date are required' })
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
      return res.status(400).json({ detail: 'date must be YYYY-MM-DD' })

    const minSeats = Math.max(1, parseInt(passengers, 10) || 1)

    const { rows } = await pool.query(
      `SELECT f.*,
         COUNT(s.id) FILTER (WHERE s.seat_class='economy'  AND ${FREE}) AS available_economy,
         COUNT(s.id) FILTER (WHERE s.seat_class='business' AND ${FREE}) AS available_business,
         ROUND(EXTRACT(EPOCH FROM (f.arrival_time - f.departure_time)) / 60) AS duration_minutes
       FROM flights f
       LEFT JOIN seats s ON s.flight_id = f.id
       WHERE f.origin=$1 AND f.destination=$2
         AND f.departure_time::date = $3::date
         AND f.status != 'cancelled'
       GROUP BY f.id
       HAVING COUNT(s.id) FILTER (WHERE ${FREE}) >= $4
       ORDER BY f.departure_time`,
      [from, to, date, minSeats]
    )

    res.json(rows.map(f => ({
      ...f,
      available_economy:  parseInt(f.available_economy),
      available_business: parseInt(f.available_business),
      duration_minutes:   parseInt(f.duration_minutes),
    })))
  } catch (err) {
    console.error(err)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

router.get('/:id', async (req, res) => {
  try {
    const { rows: [flight] } = await pool.query('SELECT * FROM flights WHERE id=$1', [req.params.id])
    if (!flight) return res.status(404).json({ detail: 'Flight not found' })

    const { rows: seats } = await pool.query(
      `SELECT ${SEAT_COLUMNS} FROM seats WHERE flight_id=$1 ORDER BY row, col`,
      [req.params.id]
    )
    res.json({ ...flight, seats: seats.map(s => withSeatInfo(flight, s)) })
  } catch (err) {
    console.error(err)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
