import db from './database.js'

export function createTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS flights (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      flight_number   TEXT    UNIQUE NOT NULL,
      origin          TEXT    NOT NULL,
      origin_name     TEXT    NOT NULL,
      destination     TEXT    NOT NULL,
      destination_name TEXT   NOT NULL,
      departure_time  TEXT    NOT NULL,
      arrival_time    TEXT    NOT NULL,
      aircraft_type   TEXT    DEFAULT 'Boeing 737-800',
      price_economy   REAL    NOT NULL,
      price_business  REAL    NOT NULL,
      status          TEXT    DEFAULT 'scheduled'
    );

    CREATE TABLE IF NOT EXISTS seats (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      flight_id   INTEGER NOT NULL,
      row         INTEGER NOT NULL,
      col         TEXT    NOT NULL,
      seat_number TEXT    NOT NULL,
      seat_class  TEXT    NOT NULL,
      status      TEXT    DEFAULT 'available',
      FOREIGN KEY (flight_id) REFERENCES flights(id)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_ref     TEXT  UNIQUE NOT NULL,
      flight_id       INTEGER NOT NULL,
      passenger_name  TEXT NOT NULL,
      passenger_email TEXT NOT NULL,
      passenger_phone TEXT NOT NULL,
      seat_numbers    TEXT NOT NULL,
      total_price     REAL NOT NULL,
      status          TEXT DEFAULT 'confirmed',
      created_at      TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (flight_id) REFERENCES flights(id)
    );
  `)
}
