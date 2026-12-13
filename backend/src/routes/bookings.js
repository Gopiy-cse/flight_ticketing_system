import { Router } from 'express'
import pool from '../db.js'
import { validateCard, charge } from '../payment.js'
import { seatFeatures, seatPricing } from '../cabin.js'
import { priceAddons, BAGS, INCLUDED } from '../addons.js'

const router = Router()

function generateRef() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  return 'BK' + Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^\+?[\d\s-]{7,20}$/

async function loadBooking(db, ref) {
  const { rows: [booking] } = await db.query('SELECT * FROM bookings WHERE booking_ref=$1', [ref])
  if (!booking) return null
  const flightById = async id => (id ? (await db.query('SELECT * FROM flights WHERE id=$1', [id])).rows[0] : null)
  const flight = await flightById(booking.flight_id)
  const return_flight = await flightById(booking.return_flight_id)

  const { rows: pax } = await db.query(
    'SELECT id, leg, seat_number, seat_class, passenger_name, price, seat_fee FROM booking_passengers WHERE booking_id=$1 ORDER BY id',
    [booking.id]
  )
  const { rows: addons } = await db.query(
    'SELECT booking_passenger_id, kind, code, label, price FROM booking_addons WHERE booking_id=$1 ORDER BY id',
    [booking.id]
  )
  for (const p of pax) {
    p.addons = addons.filter(a => a.booking_passenger_id === p.id).map(({ booking_passenger_id, ...a }) => a)
    p.bag_kg = INCLUDED[p.seat_class].bag_kg + p.addons.reduce((kg, a) => kg + (BAGS[a.code]?.kg ?? 0), 0)
    delete p.id
  }
  let legs
  if (pax.length) {
    legs = [{ leg: 'outbound', flight, passengers: pax.filter(p => p.leg === 'outbound') }]
    if (return_flight) legs.push({ leg: 'return', flight: return_flight, passengers: pax.filter(p => p.leg === 'return') })
  } else {
    // Bookings made before per-passenger records existed
    const { rows } = await db.query(
      'SELECT seat_number, seat_class FROM seats WHERE flight_id=$1 AND seat_number = ANY($2)',
      [booking.flight_id, booking.seat_numbers]
    )
    legs = [{
      leg: 'outbound', flight,
      passengers: rows.map(s => ({
        ...s, passenger_name: booking.passenger_name, seat_fee: 0, addons: [], bag_kg: INCLUDED[s.seat_class].bag_kg,
      })),
    }]
  }
  return { ...booking, flight, return_flight, legs }
}

router.post('/', async (req, res) => {
  const { hold_id, contact, passengers, payment, exit_row_ack } = req.body ?? {}

  if (typeof hold_id !== 'string') return res.status(400).json({ detail: 'hold_id is required' })
  const email = String(contact?.email ?? '').trim()
  const phone = String(contact?.phone ?? '').trim()
  if (!EMAIL_RE.test(email)) return res.status(400).json({ detail: 'A valid contact email is required' })
  if (!PHONE_RE.test(phone)) return res.status(400).json({ detail: 'A valid contact phone is required' })
  if (!Array.isArray(passengers) || !passengers.length)
    return res.status(400).json({ detail: 'passengers[] is required' })
  const names = passengers.map(p => String(p?.name ?? '').trim())
  if (names.some(n => n.length < 2 || n.length > 60))
    return res.status(400).json({ detail: 'Every passenger needs a name (2–60 characters)' })

  const card = validateCard(payment)
  if (!card.ok) return res.status(422).json({ detail: 'Payment details are invalid', errors: card.errors })

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: [hold] } = await client.query(
      'SELECT *, expires_at > NOW() AS live FROM seat_holds WHERE id=$1 FOR UPDATE', [hold_id]
    )
    if (!hold) { await client.query('ROLLBACK'); return res.status(404).json({ detail: 'Seat hold not found' }) }
    if (hold.status !== 'active' || !hold.live) {
      await client.query('ROLLBACK')
      return res.status(410).json({ detail: 'Your 10-minute seat hold has expired. Please select seats again.' })
    }
    if (hold.legs[0].seat_numbers.length !== names.length) {
      await client.query('ROLLBACK')
      return res.status(400).json({ detail: 'Number of passengers must match the number of held seats' })
    }

    const legRows = []
    let total_price = 0
    for (const l of hold.legs) {
      const { rows: [flight] } = await client.query('SELECT * FROM flights WHERE id=$1', [l.flight_id])
      const { rows: seats } = await client.query(
        `SELECT id, row, col, seat_number, seat_class FROM seats
          WHERE flight_id=$1 AND hold_id=$2 AND status='available' FOR UPDATE`,
        [l.flight_id, hold_id]
      )
      const bySn = Object.fromEntries(seats.map(s => [s.seat_number, s]))
      if (l.seat_numbers.some(sn => !bySn[sn])) {
        await client.query('ROLLBACK')
        return res.status(409).json({ detail: 'Some held seats are no longer available. Please select seats again.' })
      }
      const ordered = l.seat_numbers.map(sn => bySn[sn])
      for (const [i, s] of ordered.entries()) {
        const { price, seat_fee } = seatPricing(flight, s)
        Object.assign(s, { price, seat_fee, exit_row: seatFeatures(s).exit_row })
        total_price += price

        const priced = priceAddons(passengers[i]?.addons?.[l.leg], s.seat_class)
        if (priced.error) { await client.query('ROLLBACK'); return res.status(400).json({ detail: priced.error }) }
        s.addons = priced.items
        total_price += priced.items.reduce((sum, a) => sum + a.price, 0)
      }
      legRows.push({ leg: l.leg, flight, seats: ordered })
    }

    if (exit_row_ack !== true && legRows.some(l => l.seats.some(s => s.exit_row))) {
      await client.query('ROLLBACK')
      return res.status(400).json({
        detail: 'Exit-row seats need confirmation that each traveller in them is 15 or older and able to help in an emergency.',
      })
    }

    const result = charge(card)
    if (!result.approved) {
      await client.query('ROLLBACK')
      return res.status(402).json({ detail: result.reason })
    }

    const allSeatIds = legRows.flatMap(l => l.seats.map(s => s.id))
    await client.query(
      "UPDATE seats SET status='booked', hold_id=NULL, held_until=NULL WHERE id = ANY($1::int[])", [allSeatIds]
    )

    let booking_ref
    for (let i = 0; i < 10; i++) {
      booking_ref = generateRef()
      const { rows } = await client.query('SELECT 1 FROM bookings WHERE booking_ref=$1', [booking_ref])
      if (!rows.length) break
    }

    const [out, ret] = legRows
    const { rows: [booking] } = await client.query(
      `INSERT INTO bookings
         (booking_ref, flight_id, return_flight_id, trip_type, passenger_name, passenger_email, passenger_phone,
          seat_numbers, total_price, status, payment_brand, payment_last4, payment_ref, paid_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'confirmed',$10,$11,$12,NOW()) RETURNING id`,
      [booking_ref, out.flight.id, ret?.flight.id ?? null, ret ? 'round_trip' : 'one_way',
       names[0], email, phone, out.seats.map(s => s.seat_number), total_price,
       result.brand, result.last4, result.payment_ref]
    )

    for (const l of legRows) {
      for (const [i, s] of l.seats.entries()) {
        const { rows: [bp] } = await client.query(
          `INSERT INTO booking_passengers (booking_id, leg, flight_id, seat_number, seat_class, passenger_name, price, seat_fee)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [booking.id, l.leg, l.flight.id, s.seat_number, s.seat_class, names[i], s.price, s.seat_fee]
        )
        for (const a of s.addons) {
          await client.query(
            `INSERT INTO booking_addons (booking_id, booking_passenger_id, kind, code, label, price)
             VALUES ($1,$2,$3,$4,$5,$6)`,
            [booking.id, bp.id, a.kind, a.code, a.label, a.price]
          )
        }
      }
    }
    await client.query("UPDATE seat_holds SET status='booked' WHERE id=$1", [hold_id])

    const full = await loadBooking(client, booking_ref)
    await client.query('COMMIT')
    res.status(201).json(full)
  } catch (err) {
    await client.query('ROLLBACK')
    console.error(err)
    res.status(500).json({ detail: 'Internal server error' })
  } finally {
    client.release()
  }
})

router.get('/:ref', async (req, res) => {
  try {
    const booking = await loadBooking(pool, req.params.ref.toUpperCase())
    if (!booking) return res.status(404).json({ detail: 'Booking not found' })
    res.json(booking)
  } catch (err) {
    console.error(err)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
