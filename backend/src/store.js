import { readFileSync, writeFileSync, existsSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_FILE = join(__dirname, '../data.json')

let store = {
  _seq: { flights: 0, seats: 0, bookings: 0 },
  flights: [],
  seats: [],
  bookings: [],
}

export function loadStore() {
  if (existsSync(DATA_FILE)) {
    store = JSON.parse(readFileSync(DATA_FILE, 'utf-8'))
  }
}

export function persistStore() {
  writeFileSync(DATA_FILE, JSON.stringify(store, null, 2))
}

function nextId(table) {
  return ++store._seq[table]
}

// ── Flights ──────────────────────────────────────────────────────────────────

export function insertFlight(data) {
  const flight = { id: nextId('flights'), ...data }
  store.flights.push(flight)
  return flight
}

export function findFlights({ origin, destination, date } = {}) {
  return store.flights.filter(f => {
    if (origin      && f.origin      !== origin.toUpperCase())      return false
    if (destination && f.destination !== destination.toUpperCase()) return false
    if (date        && !f.departure_time.startsWith(date))          return false
    if (f.status === 'cancelled') return false
    return true
  })
}

export function findFlightById(id) {
  return store.flights.find(f => f.id === Number(id)) ?? null
}

// ── Seats ─────────────────────────────────────────────────────────────────────

export function insertSeats(seats) {
  for (const s of seats) {
    store.seats.push({ id: nextId('seats'), ...s })
  }
}

export function findSeatsByFlight(flightId) {
  const id = Number(flightId)
  return store.seats
    .filter(s => s.flight_id === id)
    .sort((a, b) => a.row - b.row || a.col.localeCompare(b.col))
}

export function findAvailableSeat(flightId, seatNumber) {
  return store.seats.find(
    s => s.flight_id === Number(flightId) && s.seat_number === seatNumber && s.status === 'available'
  ) ?? null
}

export function markSeatsBooked(seatIds) {
  for (const seat of store.seats) {
    if (seatIds.includes(seat.id)) seat.status = 'booked'
  }
}

export function countAvailable(flightId, seatClass) {
  return store.seats.filter(
    s => s.flight_id === Number(flightId) && s.seat_class === seatClass && s.status === 'available'
  ).length
}

// ── Bookings ──────────────────────────────────────────────────────────────────

export function insertBooking(data) {
  const booking = {
    id: nextId('bookings'),
    created_at: new Date().toISOString(),
    ...data,
  }
  store.bookings.push(booking)
  return booking
}

export function findBookingByRef(ref) {
  return store.bookings.find(b => b.booking_ref === ref.toUpperCase()) ?? null
}

export function refExists(ref) {
  return store.bookings.some(b => b.booking_ref === ref)
}
