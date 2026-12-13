<template>
  <div class="home">
    <!-- Ambient background -->
    <div class="bg-layer" aria-hidden="true">
      <div class="orb orb-1"></div>
      <div class="orb orb-2"></div>
      <div class="orb orb-3"></div>
    </div>

    <div class="hero-wrap">
      <!-- Headline -->
      <div class="headline">
        <div class="eyebrow">
          <span class="dot-pulse"></span>
          15+ flights across 6 Indian cities
        </div>
        <h1>Where are you<br><span class="gradient-text">flying today?</span></h1>
        <p class="sub">Search, pick your seat, and board — all in one place.</p>
      </div>

      <!-- Search card -->
      <div class="search-card glass">
        <div v-if="error" class="error-banner">{{ error }}</div>

        <div class="trip-toggle" role="radiogroup" aria-label="Trip type">
          <button
            v-for="t in TRIP_TYPES" :key="t.value"
            type="button" role="radio" :aria-checked="form.tripType === t.value"
            :class="{ active: form.tripType === t.value }"
            @click="form.tripType = t.value"
          >{{ t.label }}</button>
        </div>

        <div class="search-row">
          <!-- From -->
          <div class="field-group field-airport">
            <label>From</label>
            <select v-model="form.from">
              <option v-for="a in AIRPORTS" :key="a.code" :value="a.code">
                {{ a.city }} ({{ a.code }})
              </option>
            </select>
          </div>

          <!-- Swap -->
          <button class="swap-btn" @click="swap" title="Swap airports">
            <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
              <path d="M8 5a1 1 0 100 2h5.586l-1.293 1.293a1 1 0 001.414 1.414l3-3a1 1 0 000-1.414l-3-3a1 1 0 10-1.414 1.414L13.586 5H8zm-5 7a1 1 0 011-1h5.586l-1.293-1.293a1 1 0 111.414-1.414l3 3a1 1 0 010 1.414l-3 3a1 1 0 11-1.414-1.414L7.586 13H4a1 1 0 01-1-1z"/>
            </svg>
          </button>

          <!-- To -->
          <div class="field-group field-airport">
            <label>To</label>
            <select v-model="form.to">
              <option v-for="a in AIRPORTS" :key="a.code" :value="a.code">
                {{ a.city }} ({{ a.code }})
              </option>
            </select>
          </div>

          <!-- Dates -->
          <DateRangePicker
            v-model:date="form.date"
            v-model:return-date="form.returnDate"
            :mode="form.tripType === 'round_trip' ? 'range' : 'single'"
            :min="today"
          />

          <!-- Passengers -->
          <div class="field-group field-narrow">
            <label>Passengers</label>
            <div class="pax-ctrl">
              <button @click="dec" :disabled="form.passengers <= 1">−</button>
              <span>{{ form.passengers }}</span>
              <button @click="inc" :disabled="form.passengers >= 9">+</button>
            </div>
          </div>

          <!-- Search -->
          <button class="btn btn-primary search-btn" @click="search" :disabled="!canSearch || loading">
            <span v-if="loading" class="btn-spinner"></span>
            <svg v-else viewBox="0 0 20 20" fill="currentColor" width="17" height="17">
              <path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clip-rule="evenodd"/>
            </svg>
            Search
          </button>
        </div>

        <!-- Popular routes -->
        <div class="popular">
          <span class="pop-label">Quick picks:</span>
          <button v-for="r in POPULAR" :key="r.from+r.to" class="route-chip" @click="pickRoute(r)">
            {{ r.fromCity }} → {{ r.toCity }}
          </button>
        </div>
      </div>

      <!-- Stats -->
      <div class="stats-row">
        <div v-for="(s, i) in STATS" :key="i" class="stat-item">
          <span class="stat-num">{{ s.num }}</span>
          <span class="stat-lbl">{{ s.label }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useFlightStore } from '../stores/flightStore'
import { useBookingStore } from '../stores/bookingStore'
import { AIRPORTS } from '../constants/airports'
import { storeToRefs } from 'pinia'
import DateRangePicker from '../components/DateRangePicker.vue'

const router = useRouter()
const store  = useFlightStore()
const bookingStore = useBookingStore()
const { loading, error } = storeToRefs(store)

// Local-date helpers (toISOString() is UTC, so it shows "yesterday" for early-morning IST)
const pad = n => String(n).padStart(2, '0')
const addDays = n => {
  const d = new Date(); d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const today = addDays(0)

const TRIP_TYPES = [
  { value: 'one_way',    label: 'One-way' },
  { value: 'round_trip', label: 'Round-trip' },
]

const form = reactive({
  tripType:   'one_way',
  from:       'DEL',
  to:         'BOM',
  date:       addDays(1),
  returnDate: addDays(2),
  passengers: 1,
})

watch(() => form.date, d => { if (form.returnDate < d) form.returnDate = d })

const POPULAR = [
  { from: 'DEL', to: 'BOM', fromCity: 'New Delhi', toCity: 'Mumbai' },
  { from: 'BOM', to: 'BLR', fromCity: 'Mumbai',    toCity: 'Bengaluru' },
  { from: 'DEL', to: 'BLR', fromCity: 'New Delhi', toCity: 'Bengaluru' },
  { from: 'HYD', to: 'MAA', fromCity: 'Hyderabad', toCity: 'Chennai' },
]

const STATS = [
  { num: '15+',   label: 'Daily Flights' },
  { num: '6',     label: 'Major Cities' },
  { num: '170',   label: 'Seats Per Flight' },
  { num: '₹2,499', label: 'Fares From' },
]

const canSearch = computed(() =>
  form.from && form.to && form.date && form.from !== form.to
  && (form.tripType === 'one_way' || (form.returnDate && form.returnDate >= form.date))
)

function swap() {
  const tmp = form.from; form.from = form.to; form.to = tmp
}

function dec() { if (form.passengers > 1) form.passengers-- }
function inc() { if (form.passengers < 9) form.passengers++ }

function pickRoute(r) {
  form.from = r.from
  form.to   = r.to
}

async function search() {
  if (!canSearch.value) return
  const roundTrip = form.tripType === 'round_trip'
  bookingStore.startTrip({ type: form.tripType, pax: form.passengers, retDate: roundTrip ? form.returnDate : null })
  Object.assign(store.searchParams, { from: form.from, to: form.to, date: form.date, passengers: form.passengers })
  await store.searchFlights()
  router.push({
    path: '/flights',
    query: {
      from: form.from, to: form.to, date: form.date, passengers: form.passengers,
      trip: form.tripType, leg: 'outbound',
      ...(roundTrip && { ret: form.returnDate }),
    },
  })
}
</script>

<style scoped>
.home {
  min-height: calc(100dvh - 60px);
  display: flex; align-items: center; justify-content: center;
  position: relative; overflow: hidden; padding: 40px 20px;
}

/* Background orbs */
.bg-layer { position: absolute; inset: 0; pointer-events: none; }
.orb {
  position: absolute; border-radius: 50%;
  filter: blur(80px); opacity: 0.35;
}
.orb-1 {
  width: 500px; height: 400px; top: 10%; left: 5%;
  background: radial-gradient(circle, rgba(37,99,235,0.6) 0%, transparent 70%);
}
.orb-2 {
  width: 400px; height: 400px; top: 20%; right: 10%;
  background: radial-gradient(circle, rgba(139,92,246,0.5) 0%, transparent 70%);
}
.orb-3 {
  width: 300px; height: 300px; bottom: 10%; left: 40%;
  background: radial-gradient(circle, rgba(16,185,129,0.3) 0%, transparent 70%);
}

.hero-wrap {
  position: relative; z-index: 1;
  width: 100%; max-width: 900px;
  display: flex; flex-direction: column; gap: 28px; align-items: center;
}

/* Headline */
.headline { text-align: center; }
.eyebrow {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 6px 16px; border-radius: 100px;
  background: rgba(59,130,246,0.12); border: 1px solid rgba(59,130,246,0.25);
  color: #60a5fa; font-size: 0.8rem; font-weight: 600;
  letter-spacing: 0.03em; margin-bottom: 20px; text-transform: uppercase;
}
.dot-pulse {
  width: 7px; height: 7px; border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 6px #34d399;
  animation: pulse 2s ease-in-out infinite;
}
@keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.4 } }

h1 { font-size: clamp(2rem, 5vw, 3rem); font-weight: 800; letter-spacing: -0.03em; line-height: 1.1; margin-bottom: 12px; }
.gradient-text {
  background: linear-gradient(120deg, #3b82f6 0%, #8b5cf6 50%, #f59e0b 100%);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent;
}
.sub { color: var(--text-2); font-size: 1rem; }

/* Search card */
.search-card {
  width: 100%; padding: 24px 24px 20px;
  border-radius: var(--radius-lg);
}

.trip-toggle {
  display: inline-flex; gap: 2px; padding: 3px; margin-bottom: 16px;
  background: rgba(255,255,255,0.05); border: 1px solid var(--border);
  border-radius: 100px;
}
.trip-toggle button {
  padding: 6px 16px; border-radius: 100px; border: none; cursor: pointer;
  background: transparent; color: var(--text-2);
  font-size: 0.82rem; font-weight: 600; transition: var(--t);
}
.trip-toggle button:hover:not(.active) { color: var(--text-1); }
.trip-toggle button.active { background: var(--color-primary); color: #fff; }

.error-banner {
  margin-bottom: 14px; padding: 10px 14px;
  background: rgba(239,68,68,0.1); border: 1px solid rgba(239,68,68,0.25);
  border-radius: var(--radius-sm); color: #f87171; font-size: 0.875rem;
}

.search-row {
  display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap;
}

.field-group { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 130px; }
.field-group label { font-size: 0.72rem; font-weight: 600; color: var(--text-2); letter-spacing: 0.06em; text-transform: uppercase; }
.field-group select, .field-group input {
  height: 44px; padding: 0 12px;
  background: rgba(255,255,255,0.06);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-1); font-size: 0.95rem;
  transition: var(--t);
}
.field-group select:focus, .field-group input:focus {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px rgba(59,130,246,0.15);
  outline: none;
}

.field-narrow { min-width: 100px; max-width: 110px; }

.swap-btn {
  width: 36px; height: 44px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: rgba(255,255,255,0.06); border: 1px solid var(--border);
  border-radius: var(--radius-sm); color: var(--text-2);
  transition: var(--t); cursor: pointer;
}
.swap-btn:hover { background: var(--bg-card-hover); color: var(--text-1); }

.pax-ctrl {
  height: 44px; display: flex; align-items: center;
  background: rgba(255,255,255,0.06); border: 1px solid var(--border);
  border-radius: var(--radius-sm); overflow: hidden;
}
.pax-ctrl button {
  width: 36px; height: 100%;
  background: none; border: none; color: var(--text-2);
  font-size: 1.1rem; cursor: pointer; transition: var(--t);
}
.pax-ctrl button:hover:not(:disabled) { background: rgba(255,255,255,0.08); color: var(--text-1); }
.pax-ctrl button:disabled { opacity: 0.3; cursor: not-allowed; }
.pax-ctrl span { flex: 1; text-align: center; font-size: 0.95rem; font-weight: 600; }

.search-btn {
  height: 44px; padding: 0 20px; flex-shrink: 0;
  gap: 8px; font-size: 0.95rem; font-weight: 600;
  border-radius: var(--radius-sm);
  background: var(--color-primary);
  color: #fff; border: none; cursor: pointer; transition: var(--t);
  display: flex; align-items: center;
}
.search-btn:hover:not(:disabled) { background: var(--color-primary-dark); transform: translateY(-1px); }
.search-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.btn-spinner {
  width: 15px; height: 15px; border: 2px solid rgba(255,255,255,0.3);
  border-top-color: #fff; border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

/* Popular routes */
.popular {
  margin-top: 16px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
}
.pop-label { font-size: 0.75rem; color: var(--text-3); font-weight: 500; white-space: nowrap; }
.route-chip {
  padding: 5px 12px; border-radius: 100px;
  background: rgba(255,255,255,0.05); border: 1px solid var(--border);
  color: var(--text-2); font-size: 0.8rem; cursor: pointer;
  transition: var(--t);
}
.route-chip:hover { background: rgba(59,130,246,0.1); border-color: rgba(59,130,246,0.3); color: #60a5fa; }

/* Stats */
.stats-row {
  display: flex; gap: 32px; align-items: center; justify-content: center;
}
.stat-item { display: flex; flex-direction: column; align-items: center; gap: 2px; }
.stat-num { font-size: 1.3rem; font-weight: 700; color: var(--text-1); }
.stat-lbl { font-size: 0.72rem; color: var(--text-3); text-transform: uppercase; letter-spacing: 0.05em; }

/* Tablets: the fields fill the first row, so Search wraps — give it the whole second row */
@media (max-width: 900px) {
  .search-btn { flex-basis: 100%; justify-content: center; }
}

@media (max-width: 640px) {
  .home { padding: 28px 14px; align-items: flex-start; }
  .hero-wrap { gap: 22px; }
  .eyebrow { margin-bottom: 14px; font-size: 0.7rem; }
  .search-card { padding: 18px 16px 16px; }
  /* From / swap / To stacked full width, dates and passengers side by side, Search full width */
  .search-row { display: grid; grid-template-columns: 1fr 1fr; align-items: end; gap: 12px 10px; }
  .field-group, .field-date, .field-narrow { min-width: 0; max-width: none; }
  .field-airport, .search-btn { grid-column: 1 / -1; }
  .swap-btn { grid-column: 1 / -1; justify-self: center; height: 32px; margin: -4px 0; transform: rotate(90deg); }
  .search-btn { justify-content: center; }
  .stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; width: 100%; }
  .stat-num { font-size: 1.1rem; }
  .stat-lbl { font-size: 0.62rem; text-align: center; }
}
</style>