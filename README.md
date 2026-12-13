# ✈ Skyline: 3D Flight Ticketing System

A full-stack flight booking platform where travellers search flights, pick their **exact seat in an interactive 3D cabin**, pay, and get their tickets.
Built as a portfolio project with **Vue 3**, **Node.js / Express** and **PostgreSQL**.

---

## Features

- **Flight search**: one-way and round-trip across six Indian airports (DEL, BOM, BLR, MAA, HYD, CCU).
- **Weekly timetable**: flights are defined once as schedules ("AI-101 flies DEL → BOM at 06:00 on these weekdays") and expanded into dated departures automatically.
- **Modern date picker**: range calendar with a Depart/Return flow, quick picks, a mobile bottom sheet and optional per-day fares.
- **3D seat map**: orbit the cabin, hover and click seats, with colour-coded states (available, selected, taken, business).
- **Seat holds**: chosen seats are reserved for a limited time while the passenger checks out. Expired holds release themselves.
- **Add-ons and seat fees**: per-passenger extras, plus surcharges for seats with perks such as legroom or a window.
- **Mock payment**: only the card brand and last four digits are stored. No full card numbers are ever saved.
- **Round trips**: outbound and return legs are booked together in one booking.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Vue 3, Vite, Pinia, Vue Router, TresJS (Three.js for Vue) |
| Backend | Node.js, Express, `pg` |
| Database | PostgreSQL |

## Architecture

```
┌──────────────┐    REST/JSON     ┌────────────────────┐        ┌──────────────┐
│  Vue 3 SPA   │ ───────────────► │  Express API       │ ─────► │  PostgreSQL  │
│  (Vite)      │ ◄─────────────── │  routes/*.js       │ ◄───── │              │
│  3D cabin    │                  │  schema.js seed.js │        │              │
└──────────────┘                  └────────────────────┘        └──────────────┘
```

On startup the API connects to PostgreSQL, creates any missing tables (`schema.js`), loads the timetable and generates upcoming flights and seats (`seed.js`). No separate migration step is needed.

## Data model

The key design decision is separating a **schedule** (the template) from a **flight** (one dated departure):

| Concept | Meaning | Example |
|---|---|---|
| `flight_schedules` | Timetable row: which weekdays, between which dates | "AI-101, DEL → BOM, 06:00, Mon-Sun, valid from 1 Jan" |
| `flights` | One row per actual departure; seats and bookings attach here | "AI-101 on 14 Dec 2026" |

```mermaid
erDiagram
  airports ||--o{ flight_schedules : "origin / destination"
  airports ||--o{ flights : "origin / destination"
  flight_schedules ||--o{ flights : generates
  flights ||--o{ seats : has
  flights ||--o{ bookings : "outbound / return"
  seat_holds ||--o{ seats : reserves
  bookings ||--o{ booking_passengers : has
  booking_passengers ||--o{ booking_addons : has
```

Notes:
- Departure times are computed in the **origin airport's timezone** and stored as `TIMESTAMPTZ`.
- `UNIQUE (flight_number, departure_time)` means the same flight number can run every day, but never twice at the same moment.
- Generation is idempotent: re-running it never duplicates flights or resets a cancelled or delayed one.
- A seat counts as held only while `held_until` is in the future, so no cleanup job is needed.

## Getting started

### Prerequisites

- Node.js 18 or newer
- PostgreSQL 14 or newer (running locally)

### 1. Database

```sql
CREATE USER skyline WITH PASSWORD 'skyline';
CREATE DATABASE skyline OWNER skyline;
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env     # then adjust the values below
npm run dev              # or: node app.js
```

API: http://localhost:8000 · health check: http://localhost:8000/health

The first start creates the tables, loads the timetable and generates about 30 days of flights with 170 seats each. This can take a few seconds.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

App: http://localhost:5173

### Configuration (`backend/.env`)

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8000` | API port |
| `DATABASE_URL` | none | PostgreSQL connection string, e.g. `postgresql://skyline:skyline@localhost:5432/skyline` (use whichever variables your `db.js` reads) |
| `FLIGHT_HORIZON_DAYS` | `30` | How many days ahead flights are generated; the window rolls forward every 6 hours |

## Managing flights

Flights come from the `flight_schedules` table. Days use ISO numbers: **1 = Monday … 7 = Sunday**.

```sql
-- Add a new route that flies Mon/Wed/Fri
INSERT INTO flight_schedules
  (flight_number, origin, destination, departure_local, duration_minutes,
   days_of_week, valid_from, price_economy, price_business)
VALUES ('AI-950', 'DEL', 'MAA', '06:45', 170, '{1,3,5}', '2026-01-01', 5999, 16999);

-- Cancel a single date
UPDATE flights SET status = 'cancelled'
WHERE flight_number = 'AI-950' AND departure_time::date = '2026-12-21';

-- Stop a route from generating new flights
UPDATE flight_schedules SET active = FALSE WHERE flight_number = 'AI-950';
```

The next generation run (server start or the 6-hour timer) creates the new dated flights and their seats.

## API overview

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Service status |
| `GET` | `/api/flights/search` | Search dated flights |
| `GET` | `/api/schedules?from=DEL&to=BOM` | Timetable: operating weekdays and validity dates |
| `GET` | `/api/schedules/fares?from=DEL&to=BOM&month=2026-12` | Cheapest fare per day, for the calendar |
| `POST` | `/api/bookings` | Create a booking |

The seat map, seat holds and add-ons live under `/api/flights`, `/api/holds` and `/api/addons`. See `backend/routes/` for the full list.

## Project structure

```
backend/
├── app.js            # Express app + startup
├── db.js             # PostgreSQL pool
├── schema.js         # Tables, indexes, constraints (idempotent)
├── seed.js           # Timetable + flight and seat generator
└── routes/
    ├── flights.js    # Search
    ├── seats.js      # Seat map
    ├── holds.js      # Temporary seat holds
    ├── bookings.js   # Bookings and payment
    ├── addons.js     # Extras
    └── schedules.js  # Timetable and fares

frontend/src/
├── views/            # HomeView, seat selection, checkout, ...
├── components/       # DateRangePicker, 3D cabin, ...
└── stores/           # Pinia stores
```

## Roadmap

- [x] Schedule-based flight model with timezone-aware generation
- [x] Search, round trips and date-range calendar
- [x] Seat holds, add-ons and mock payment
- [ ] 3D boarding pass (flip and tilt animation, QR code)
- [ ] PDF ticket and email delivery
- [ ] Admin dashboard (manage schedules, view bookings)
- [ ] Automated tests (including concurrent seat-booking tests)
- [ ] Docker setup and deployment

## Author

Built by **Gopiy K J**

## License

MIT. Add a `LICENSE` file before publishing.
