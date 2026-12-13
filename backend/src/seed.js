import pool from './db.js'

// How many days ahead to keep generated flights (today + N). Override with FLIGHT_HORIZON_DAYS.
const HORIZON_DAYS = Number(process.env.FLIGHT_HORIZON_DAYS) || 30

// ISO weekdays: 1 = Mon … 7 = Sun
const ALL = [1, 2, 3, 4, 5, 6, 7]
const MWF = [1, 3, 5]
const TTS = [2, 4, 6]

// Helper: one row of the timetable.  S(flight, from, to, 'HH:MM' local, minutes, economy ₹, business ₹, days)
const S = (flight_number, origin, destination, departure_local, duration_minutes,
           price_economy, price_business, days_of_week = ALL) =>
  ({ flight_number, origin, destination, departure_local, duration_minutes, price_economy, price_business, days_of_week })

// The timetable. Edit this (or the flight_schedules table) to change which days a flight operates.
const SCHEDULES = [
  // DEL ⇄ BOM
  S('AI-101', 'DEL', 'BOM', '06:00', 130, 4999, 13999),
  S('AI-103', 'DEL', 'BOM', '14:30', 130, 5499, 14999),
  S('AI-105', 'DEL', 'BOM', '07:30', 130, 4799, 13499),
  S('AI-102', 'BOM', 'DEL', '09:30', 130, 4999, 13999),
  S('AI-104', 'BOM', 'DEL', '18:00', 130, 4999, 13999),
  S('AI-106', 'BOM', 'DEL', '08:00', 130, 4999, 13999, MWF),
  S('AI-108', 'BOM', 'DEL', '19:30', 130, 4999, 13999, [5, 7]),
  // DEL ⇄ BLR
  S('AI-201', 'DEL', 'BLR', '07:00', 180, 5499, 15999),
  S('AI-203', 'DEL', 'BLR', '10:00', 180, 5299, 15499),
  S('AI-202', 'BLR', 'DEL', '11:30', 180, 5499, 15999),
  S('AI-204', 'BLR', 'DEL', '17:00', 180, 5499, 15999),
  S('AI-206', 'BLR', 'DEL', '09:00', 180, 5499, 15999, TTS),
  // BOM ⇄ BLR
  S('AI-301', 'BOM', 'BLR', '08:00',  90, 3999, 10999),
  S('AI-302', 'BLR', 'BOM', '16:00',  90, 3999, 10999),
  S('AI-304', 'BLR', 'BOM', '10:30',  90, 3999, 10999, MWF),
  // DEL ⇄ HYD
  S('AI-401', 'DEL', 'HYD', '12:00', 150, 5199, 14999),
  S('AI-402', 'HYD', 'DEL', '18:30', 150, 5199, 14999),
  S('AI-404', 'HYD', 'DEL', '07:45', 150, 5199, 14999, TTS),
  // BLR ⇄ MAA
  S('AI-501', 'BLR', 'MAA', '15:00',  60, 2499,  6999),
  S('AI-502', 'MAA', 'BLR', '19:00',  60, 2499,  6999),
  S('AI-504', 'MAA', 'BLR', '12:00',  60, 2499,  6999, [6, 7]),
  // CCU ⇄ DEL
  S('AI-601', 'CCU', 'DEL', '09:00', 150, 4799, 13499),
  S('AI-604', 'CCU', 'DEL', '08:30', 150, 4799, 13499),
  S('AI-606', 'CCU', 'DEL', '15:30', 150, 4799, 13499, [5, 6, 7]),
  S('AI-602', 'DEL', 'CCU', '16:00', 150, 4799, 13499),
  // BOM ⇄ HYD
  S('AI-701', 'BOM', 'HYD', '13:00',  90, 3499,  9999),
  S('AI-702', 'HYD', 'BOM', '17:30',  90, 3499,  9999),
  S('AI-704', 'HYD', 'BOM', '11:00',  90, 3499,  9999, [1, 2, 3, 4, 5]),
  // HYD ⇄ MAA
  S('AI-801', 'HYD', 'MAA', '10:00',  75, 2999,  7999),
  S('AI-802', 'MAA', 'HYD', '14:00',  75, 2999,  7999),
  S('AI-804', 'MAA', 'HYD', '18:15',  75, 2999,  7999, [3, 5, 7]),
  // BOM ⇄ MAA
  S('AI-901', 'BOM', 'MAA', '11:00',  90, 3299,  8999),
  S('AI-902', 'MAA', 'BOM', '16:30',  90, 3299,  8999),
  S('AI-904', 'MAA', 'BOM', '09:30',  90, 3299,  8999, TTS),
]

const SCHEDULES_VALID_FROM = '2026-01-01' // fixed, so re-running the seed never creates duplicates
const LEGACY_MIGRATION = 'flights_to_schedules_v1'

/** Insert the timetable. Existing rows are left alone, so manual edits in the DB survive restarts. */
async function seedSchedules() {
  for (const s of SCHEDULES) {
    await pool.query(
      `INSERT INTO flight_schedules
         (flight_number, origin, destination, departure_local, duration_minutes,
          days_of_week, valid_from, price_economy, price_business)
       VALUES ($1,$2,$3,$4,$5,$6::smallint[],$7,$8,$9)
       ON CONFLICT (flight_number, valid_from) DO NOTHING`,
      [s.flight_number, s.origin, s.destination, s.departure_local, s.duration_minutes,
       s.days_of_week, SCHEDULES_VALID_FROM, s.price_economy, s.price_business]
    )
  }
}

/**
 * One-time clean-up: the old seed hard-coded a few flights on fixed dates (no schedule_id).
 * Remove those demo rows, but keep any that already have bookings.
 */
async function retireLegacyFlights() {
  const done = await pool.query('SELECT 1 FROM schema_migrations WHERE name = $1', [LEGACY_MIGRATION])
  if (done.rowCount) return 0

  const legacy = `
    SELECT f.id FROM flights f
    WHERE f.schedule_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.flight_id = f.id OR b.return_flight_id = f.id)
      AND NOT EXISTS (SELECT 1 FROM booking_passengers p WHERE p.flight_id = f.id)`

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(`DELETE FROM seats WHERE flight_id IN (${legacy})`)
    const { rowCount } = await client.query(`DELETE FROM flights WHERE id IN (${legacy})`)
    await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [LEGACY_MIGRATION])
    await client.query('COMMIT')
    return rowCount
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

/**
 * Turn schedules into dated flights for today … today + days.
 * A departure is created for every date that (a) falls on one of the schedule's weekdays and
 * (b) is inside valid_from … valid_to. Times are computed in the ORIGIN airport's timezone.
 * Safe to run any time: existing flights are skipped (UNIQUE flight_number + departure_time),
 * so cancelled/delayed flights keep their status.
 */
export async function extendFlights(days = HORIZON_DAYS) {
  const flights = await pool.query(`
    INSERT INTO flights
      (schedule_id, flight_number, origin, origin_name, destination, destination_name,
       departure_time, arrival_time, price_economy, price_business, aircraft_type, status)
    SELECT s.id, s.flight_number, s.origin, ao.city, s.destination, ad.city,
           dp.ts, dp.ts + make_interval(mins => s.duration_minutes),
           s.price_economy, s.price_business, s.aircraft_type, 'scheduled'
    FROM flight_schedules s
    JOIN airports ao ON ao.code = s.origin
    JOIN airports ad ON ad.code = s.destination
    CROSS JOIN generate_series(0, $1::int) AS g(n)
    CROSS JOIN LATERAL (SELECT (NOW() AT TIME ZONE ao.timezone)::date + g.n AS d) dd
    CROSS JOIN LATERAL (SELECT (dd.d + s.departure_local) AT TIME ZONE ao.timezone AS ts) dp
    WHERE s.active
      AND dd.d >= s.valid_from
      AND (s.valid_to IS NULL OR dd.d <= s.valid_to)
      AND EXTRACT(ISODOW FROM dd.d)::int = ANY (s.days_of_week)
      AND dp.ts > NOW()
    ON CONFLICT (flight_number, departure_time) DO NOTHING
  `, [days])

  // 170 seats per flight (rows 1-5 business A B D E, rows 6-30 economy A-F), for flights that have none yet.
  const seats = await pool.query(`
    INSERT INTO seats (flight_id, row, col, seat_number, seat_class, status)
    SELECT f.id, r.n, c.col, r.n::text || c.col,
           CASE WHEN r.n <= 5 THEN 'business' ELSE 'economy' END, 'available'
    FROM flights f
    CROSS JOIN generate_series(1, 30) AS r(n)
    CROSS JOIN LATERAL unnest(
      CASE WHEN r.n <= 5 THEN ARRAY['A','B','D','E'] ELSE ARRAY['A','B','C','D','E','F'] END
    ) AS c(col)
    WHERE NOT EXISTS (SELECT 1 FROM seats s WHERE s.flight_id = f.id)
  `)

  return { flights: flights.rowCount, seats: seats.rowCount }
}

export async function seedData() {
  await seedSchedules()
  const retired = await retireLegacyFlights()
  if (retired) console.log(`  ✓  Removed ${retired} old fixed-date demo flights (replaced by schedules)`)
  const { flights, seats } = await extendFlights()
  console.log(flights
    ? `  ✓  Generated ${flights} flights (${seats} seats) for the next ${HORIZON_DAYS} days`
    : `  ✓  Flights already generated for the next ${HORIZON_DAYS} days`)
}