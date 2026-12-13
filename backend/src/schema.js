import pool from './db.js'

// Reference data. The timezone is what turns a schedule's local departure time ("06:00 in Delhi")
// into a real moment in time (TIMESTAMPTZ). Add new airports here (or INSERT them in SQL).
const AIRPORT_ROWS = [
  ['DEL', 'New Delhi', 'Indira Gandhi International',                  'Asia/Kolkata'],
  ['BOM', 'Mumbai',    'Chhatrapati Shivaji Maharaj International',    'Asia/Kolkata'],
  ['BLR', 'Bengaluru', 'Kempegowda International',                     'Asia/Kolkata'],
  ['MAA', 'Chennai',   'Chennai International',                        'Asia/Kolkata'],
  ['HYD', 'Hyderabad', 'Rajiv Gandhi International',                   'Asia/Kolkata'],
  ['CCU', 'Kolkata',   'Netaji Subhas Chandra Bose International',     'Asia/Kolkata'],
]

// ALTER TABLE ... ADD CONSTRAINT has no IF NOT EXISTS, so check pg_constraint first.
async function addConstraint(table, name, definition) {
  await pool.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${name}') THEN
        ALTER TABLE ${table} ADD CONSTRAINT ${name} ${definition};
      END IF;
    END $$;
  `)
}

export async function initSchema() {
  // ── NEW: airports (one row per airport; flights no longer need to repeat names) ─────────────
  await pool.query(`
    CREATE TABLE IF NOT EXISTS airports (
      code     TEXT PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
      city     TEXT NOT NULL,
      name     TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata'
    )
  `)
  await pool.query(
    `INSERT INTO airports (code, city, name, timezone)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[])
     ON CONFLICT (code) DO NOTHING`,
    [0, 1, 2, 3].map(i => AIRPORT_ROWS.map(r => r[i]))
  )

  // ── NEW: flight_schedules (the template: "AI-101 flies DEL→BOM at 06:00 on these weekdays") ──
  // days_of_week uses ISO numbers: 1 = Monday … 7 = Sunday.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS flight_schedules (
      id               SERIAL     PRIMARY KEY,
      flight_number    TEXT       NOT NULL,
      origin           TEXT       NOT NULL REFERENCES airports(code),
      destination      TEXT       NOT NULL REFERENCES airports(code),
      departure_local  TIME       NOT NULL,
      duration_minutes INTEGER    NOT NULL CHECK (duration_minutes > 0),
      days_of_week     SMALLINT[] NOT NULL,
      valid_from       DATE       NOT NULL,
      valid_to         DATE,
      aircraft_type    TEXT       NOT NULL DEFAULT 'Boeing 737-800',
      price_economy    INTEGER    NOT NULL,
      price_business   INTEGER    NOT NULL,
      active           BOOLEAN    NOT NULL DEFAULT TRUE,
      CHECK (origin <> destination),
      CHECK (cardinality(days_of_week) > 0 AND days_of_week <@ ARRAY[1,2,3,4,5,6,7]::smallint[]),
      CHECK (valid_to IS NULL OR valid_to >= valid_from),
      UNIQUE (flight_number, valid_from)
    )
  `)

  // Remembers one-time data migrations so they never run twice.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT        PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  // ── flights: now ONE ROW PER DATED DEPARTURE (same columns as before, so routes keep working) ─
  await pool.query(`
    CREATE TABLE IF NOT EXISTS flights (
      id               SERIAL PRIMARY KEY,
      flight_number    TEXT        NOT NULL,
      origin           TEXT        NOT NULL,
      origin_name      TEXT        NOT NULL,
      destination      TEXT        NOT NULL,
      destination_name TEXT        NOT NULL,
      departure_time   TIMESTAMPTZ NOT NULL,
      arrival_time     TIMESTAMPTZ NOT NULL,
      price_economy    INTEGER     NOT NULL,
      price_business   INTEGER     NOT NULL,
      aircraft_type    TEXT        NOT NULL DEFAULT 'Boeing 737-800',
      status           TEXT        NOT NULL DEFAULT 'scheduled'
    )
  `)
  await pool.query(`ALTER TABLE flights ADD COLUMN IF NOT EXISTS schedule_id INTEGER REFERENCES flight_schedules(id)`)

  // The same flight number may now repeat every day, but never twice at the same moment.
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_flight_departure ON flights (flight_number, departure_time)`)
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_flights_search ON flights (origin, destination, departure_time)`)
  await addConstraint('flights', 'fk_flights_origin',      'FOREIGN KEY (origin) REFERENCES airports(code)')
  await addConstraint('flights', 'fk_flights_destination', 'FOREIGN KEY (destination) REFERENCES airports(code)')
  await addConstraint('flights', 'flights_route_check',    'CHECK (origin <> destination)')
  await addConstraint('flights', 'flights_status_check',   `CHECK (status IN ('scheduled','delayed','cancelled','departed'))`)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS seats (
      id          SERIAL  PRIMARY KEY,
      flight_id   INTEGER NOT NULL REFERENCES flights(id),
      row         INTEGER NOT NULL,
      col         TEXT    NOT NULL,
      seat_number TEXT    NOT NULL,
      seat_class  TEXT    NOT NULL,
      status      TEXT    NOT NULL DEFAULT 'available'
    )
  `)
  // one seat per position per flight (also speeds up "all seats of flight X")
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_seat_position ON seats (flight_id, row, col)`)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id               SERIAL      PRIMARY KEY,
      booking_ref      TEXT        UNIQUE NOT NULL,
      flight_id        INTEGER     NOT NULL REFERENCES flights(id),
      passenger_name   TEXT        NOT NULL,
      passenger_email  TEXT        NOT NULL,
      passenger_phone  TEXT        NOT NULL,
      seat_numbers     TEXT[]      NOT NULL,
      total_price      INTEGER     NOT NULL,
      status           TEXT        NOT NULL DEFAULT 'confirmed',
      created_at       TIMESTAMPTZ DEFAULT NOW()
    )
  `)

  // Seat holds: a seat is held only while held_until is in the future, so expired holds need no cleanup.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS seat_holds (
      id          TEXT        PRIMARY KEY,
      legs        JSONB       NOT NULL,
      status      TEXT        NOT NULL DEFAULT 'active',
      expires_at  TIMESTAMPTZ NOT NULL,
      created_at  TIMESTAMPTZ DEFAULT NOW()
    )
  `)
  await pool.query(`
    ALTER TABLE seats ADD COLUMN IF NOT EXISTS hold_id    TEXT;
    ALTER TABLE seats ADD COLUMN IF NOT EXISTS held_until TIMESTAMPTZ;
  `)

  await pool.query(`
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS trip_type        TEXT NOT NULL DEFAULT 'one_way';
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS return_flight_id INTEGER REFERENCES flights(id);
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_brand    TEXT;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_last4    TEXT;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_ref      TEXT;
    ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paid_at          TIMESTAMPTZ;
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS booking_passengers (
      id             SERIAL  PRIMARY KEY,
      booking_id     INTEGER NOT NULL REFERENCES bookings(id),
      leg            TEXT    NOT NULL,
      flight_id      INTEGER NOT NULL REFERENCES flights(id),
      seat_number    TEXT    NOT NULL,
      seat_class     TEXT    NOT NULL,
      passenger_name TEXT    NOT NULL,
      price          INTEGER NOT NULL
    )
  `)

  // price includes seat_fee, the surcharge for the seat's perks (legroom, window, …)
  await pool.query(`
    ALTER TABLE booking_passengers ADD COLUMN IF NOT EXISTS seat_fee INTEGER NOT NULL DEFAULT 0
  `)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS booking_addons (
      id                   SERIAL  PRIMARY KEY,
      booking_id           INTEGER NOT NULL REFERENCES bookings(id),
      booking_passenger_id INTEGER NOT NULL REFERENCES booking_passengers(id),
      kind                 TEXT    NOT NULL,
      code                 TEXT    NOT NULL,
      label                TEXT    NOT NULL,
      price                INTEGER NOT NULL
    )
  `)
}