import { Router } from 'express'
import pool from '../db.js'
import { withSeatInfo } from '../cabin.js'

const router = Router()

// Public seat columns: hold_id is a booking capability and must never be exposed.
export const SEAT_COLUMNS = `id, flight_id, row, col, seat_number, seat_class,
  CASE WHEN status='available' AND held_until > NOW() THEN 'held' ELSE status END AS status`

router.get('/:flightId/seats', async (req, res) => {
  try {
    const { rows: [flight] } = await pool.query('SELECT * FROM flights WHERE id=$1', [req.params.flightId])
    if (!flight) return res.status(404).json({ detail: 'Flight not found' })

    const { rows } = await pool.query(
      `SELECT ${SEAT_COLUMNS} FROM seats WHERE flight_id=$1 ORDER BY row, col`,
      [req.params.flightId]
    )
    res.json(rows.map(s => withSeatInfo(flight, s)))
  } catch (err) {
    console.error(err)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
