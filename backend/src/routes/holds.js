import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import pool from '../db.js'
import { withSeatInfo } from '../cabin.js'

const router = Router()

export const HOLD_MINUTES = 10
const MAX_SEATS = 9

export async function releaseHold(client, holdId) {
  await client.query(
    "UPDATE seats SET hold_id=NULL, held_until=NULL WHERE hold_id=$1 AND status='available'",
    [holdId]
  )
  await client.query("UPDATE seat_holds SET status='released' WHERE id=$1 AND status='active'", [holdId])
}

// Builds the public view of a hold: flights, seats and prices per leg.
export async function describeHold(client, hold) {
  const legs = []
  let total = 0
  for (const l of hold.legs) {
    const { rows: [flight] } = await client.query('SELECT * FROM flights WHERE id=$1', [l.flight_id])
    const { rows } = await client.query(
      'SELECT seat_number, row, col, seat_class FROM seats WHERE flight_id=$1 AND seat_number = ANY($2)',
      [l.flight_id, l.seat_numbers]
    )
    const bySn = Object.fromEntries(rows.map(s => [s.seat_number, s]))
    const seats = l.seat_numbers.map(sn => withSeatInfo(flight, bySn[sn]))
    total += seats.reduce((s, x) => s + x.price, 0)
    legs.push({ leg: l.leg, flight, seats })
  }
  const expired = hold.status === 'active' && new Date(hold.expires_at) <= new Date()
  return {
    hold_id: hold.id,
    status: expired ? 'expired' : hold.status,
    expires_at: hold.expires_at,
    server_time: new Date().toISOString(),
    total_price: total,
    legs,
  }
}

router.post('/', async (req, res) => {
  const { legs, replace_hold_id } = req.body ?? {}

  if (!Array.isArray(legs) || legs.length < 1 || legs.length > 2)
    return res.status(400).json({ detail: 'legs must contain 1 (one-way) or 2 (round-trip) entries' })
  for (const l of legs) {
    const sns = l?.seat_numbers
    if (!Number.isInteger(l?.flight_id) || !Array.isArray(sns) || !sns.length || sns.length > MAX_SEATS
        || sns.some(s => typeof s !== 'string') || new Set(sns).size !== sns.length)
      return res.status(400).json({ detail: `Each leg needs a flight_id and 1–${MAX_SEATS} unique seat_numbers` })
  }
  if (legs.length === 2 && legs[0].seat_numbers.length !== legs[1].seat_numbers.length)
    return res.status(400).json({ detail: 'Outbound and return legs must have the same number of seats' })

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (typeof replace_hold_id === 'string') await releaseHold(client, replace_hold_id)

    const flights = []
    for (const l of legs) {
      const { rows: [f] } = await client.query('SELECT * FROM flights WHERE id=$1', [l.flight_id])
      if (!f) { await client.query('ROLLBACK'); return res.status(404).json({ detail: `Flight ${l.flight_id} not found` }) }
      flights.push(f)
    }
    if (flights.length === 2) {
      const [out, ret] = flights
      if (ret.origin !== out.destination || ret.destination !== out.origin) {
        await client.query('ROLLBACK')
        return res.status(400).json({ detail: 'Return flight must fly the reverse route of the outbound flight' })
      }
      if (new Date(ret.departure_time) <= new Date(out.arrival_time)) {
        await client.query('ROLLBACK')
        return res.status(400).json({ detail: 'Return flight must depart after the outbound flight arrives' })
      }
    }

    const holdId = randomUUID()
    const { rows: [{ expires_at }] } = await client.query(
      `SELECT NOW() + make_interval(mins => $1) AS expires_at`, [HOLD_MINUTES]
    )

    const unavailable = []
    const seatIds = []
    for (const [i, l] of legs.entries()) {
      const legName = i === 0 ? 'outbound' : 'return'
      const { rows } = await client.query(
        `SELECT id, seat_number, status, COALESCE(held_until > NOW(), false) AS actively_held FROM seats
          WHERE flight_id=$1 AND seat_number = ANY($2) FOR UPDATE`,
        [l.flight_id, l.seat_numbers]
      )
      const found = new Set(rows.map(r => r.seat_number))
      for (const sn of l.seat_numbers) if (!found.has(sn)) unavailable.push({ leg: legName, seat_number: sn })
      for (const r of rows) {
        if (r.status !== 'available' || r.actively_held) unavailable.push({ leg: legName, seat_number: r.seat_number })
        else seatIds.push(r.id)
      }
    }
    if (unavailable.length) {
      await client.query('ROLLBACK')
      const list = unavailable.map(u => (legs.length > 1 ? `${u.seat_number} (${u.leg})` : u.seat_number)).join(', ')
      return res.status(409).json({ detail: `Seat${unavailable.length > 1 ? 's' : ''} ${list} just became unavailable. Please pick again.`, unavailable })
    }

    await client.query('UPDATE seats SET hold_id=$1, held_until=$2 WHERE id = ANY($3::int[])', [holdId, expires_at, seatIds])
    const legsJson = legs.map((l, i) => ({ leg: i === 0 ? 'outbound' : 'return', flight_id: l.flight_id, seat_numbers: l.seat_numbers }))
    const { rows: [hold] } = await client.query(
      'INSERT INTO seat_holds (id, legs, expires_at) VALUES ($1, $2, $3) RETURNING *',
      [holdId, JSON.stringify(legsJson), expires_at]
    )
    const body = await describeHold(client, hold)
    await client.query('COMMIT')
    res.status(201).json(body)
  } catch (err) {
    await client.query('ROLLBACK')
    console.error(err)
    res.status(500).json({ detail: 'Internal server error' })
  } finally {
    client.release()
  }
})

router.get('/:id', async (req, res) => {
  try {
    const { rows: [hold] } = await pool.query('SELECT * FROM seat_holds WHERE id=$1', [req.params.id])
    if (!hold) return res.status(404).json({ detail: 'Hold not found' })
    res.json(await describeHold(pool, hold))
  } catch (err) {
    console.error(err)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

router.delete('/:id', async (req, res) => {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await releaseHold(client, req.params.id)
    await client.query('COMMIT')
    res.status(204).end()
  } catch (err) {
    await client.query('ROLLBACK')
    console.error(err)
    res.status(500).json({ detail: 'Internal server error' })
  } finally {
    client.release()
  }
})

export default router
