<template>
  <div class="flights-page">
    <!-- Header -->
    <div class="page-header">
      <button class="back-btn" @click="router.back()">
        <svg viewBox="0 0 20 20" fill="currentColor" width="18" height="18">
          <path fill-rule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clip-rule="evenodd"/>
        </svg>
      </button>
      <div class="route-summary">
        <div class="route-title">{{ fromCity }} → {{ toCity }}</div>
        <div class="route-meta">{{ formattedDate }} · {{ passengers }} {{ passengers > 1 ? 'passengers' : 'passenger' }}</div>
      </div>
      <div v-if="roundTrip" class="step-pill">
        Step {{ leg === 'return' ? 2 : 1 }} of 2 · {{ leg === 'return' ? 'Return' : 'Outbound' }}
      </div>
    </div>

    <div v-if="leg === 'return' && outboundFlight" class="outbound-chip">
      <span class="chip-label">Outbound</span>
      <span>{{ outboundFlight.flight_number }} · {{ outboundFlight.origin }} → {{ outboundFlight.destination }}</span>
      <span class="chip-meta">lands {{ fmtDateTime(outboundFlight.arrival_time) }}</span>
      <span class="chip-meta">Seats {{ bookingStore.legs.outbound.seats.map(s => s.seat_number).join(', ') }}</span>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="center-state">
      <div class="spinner"></div>
      <p>Searching flights…</p>
    </div>

    <!-- Error -->
    <div v-else-if="error" class="center-state">
      <div class="state-icon">⚠️</div>
      <p class="state-title">Could not load flights</p>
      <p class="state-sub">{{ error }}</p>
      <button class="btn btn-outline" @click="reload" style="margin-top:16px">Try again</button>
    </div>

    <!-- Empty -->
    <div v-else-if="!flights.length" class="center-state">
      <div class="state-icon">✈</div>
      <p class="state-title">No flights found</p>
      <p class="state-sub">Try a different route or date — flights run 10–13 Dec 2026.</p>
      <RouterLink to="/" class="btn btn-outline" style="margin-top:16px">Search again</RouterLink>
    </div>

    <!-- Results -->
    <div v-else class="results-wrap">
      <div class="results-info">{{ flights.length }} flight{{ flights.length > 1 ? 's' : '' }} found</div>

      <div class="flight-list">
        <div v-for="f in flights" :key="f.id" class="flight-card card" :class="{ unavailable: tooEarly(f) }">
          <!-- Top row -->
          <div class="card-main">
            <div class="airline-badge">
              <span class="airline-code">AI</span>
              <span class="flight-num">{{ f.flight_number }}</span>
              <span class="aircraft-type">{{ f.aircraft_type }}</span>
            </div>

            <div class="journey">
              <div class="endpoint">
                <span class="time">{{ fmtTime(f.departure_time) }}</span>
                <span class="city">{{ f.origin_name }}</span>
                <span class="code-tag">{{ f.origin }}</span>
              </div>
              <div class="duration-line">
                <span class="dur-label">{{ fmtDur(f.duration_minutes) }}</span>
                <div class="line">
                  <div class="dot"></div>
                  <div class="track"></div>
                  <svg class="plane-icon" viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
                    <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
                  </svg>
                  <div class="track"></div>
                  <div class="dot"></div>
                </div>
              </div>
              <div class="endpoint right">
                <span class="time">{{ fmtTime(f.arrival_time) }}</span>
                <span class="city">{{ f.destination_name }}</span>
                <span class="code-tag">{{ f.destination }}</span>
              </div>
            </div>

            <div class="prices">
              <div class="price-item eco">
                <span class="price-class">Economy</span>
                <span class="price-val">{{ fmtPrice(f.price_economy) }}</span>
                <span class="seats-left">{{ f.available_economy }} seats</span>
              </div>
              <div class="price-sep"></div>
              <div class="price-item biz">
                <span class="price-class">Business</span>
                <span class="price-val">{{ fmtPrice(f.price_business) }}</span>
                <span class="seats-left">{{ f.available_business }} seats</span>
              </div>
            </div>

            <button class="select-btn btn btn-primary" :disabled="tooEarly(f)" @click="selectFlight(f.id)">
              Select Seats
              <svg viewBox="0 0 20 20" fill="currentColor" width="15" height="15">
                <path fill-rule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clip-rule="evenodd"/>
              </svg>
            </button>
          </div>
          <p v-if="tooEarly(f)" class="too-early">Departs before your outbound flight lands</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, watch } from 'vue'
import { useRouter, useRoute, RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useFlightStore } from '../stores/flightStore'
import { useBookingStore } from '../stores/bookingStore'
import { cityName, formatDuration, formatTime, formatPrice } from '../constants/airports'

const router = useRouter()
const route  = useRoute()
const store  = useFlightStore()
const bookingStore = useBookingStore()
const { flights, loading, error } = storeToRefs(store)

const leg       = computed(() => route.query.leg || 'outbound')
const roundTrip = computed(() => (route.query.trip || bookingStore.tripType) === 'round_trip')
const outboundFlight = computed(() => bookingStore.legs.outbound.flight)

function tooEarly(f) {
  return leg.value === 'return' && outboundFlight.value
    && new Date(f.departure_time) <= new Date(outboundFlight.value.arrival_time)
}
function fmtDateTime(iso) {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
}

const from       = computed(() => route.query.from || store.searchParams.from)
const to         = computed(() => route.query.to   || store.searchParams.to)
const passengers = computed(() => parseInt(route.query.passengers || store.searchParams.passengers))
const fromCity   = computed(() => cityName(from.value))
const toCity     = computed(() => cityName(to.value))
const formattedDate = computed(() => {
  const d = route.query.date || store.searchParams.date
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
})

const fmtTime  = (iso) => formatTime(iso)
const fmtDur   = (m)   => formatDuration(m)
const fmtPrice = (n)   => formatPrice(n)

function selectFlight(id) {
  router.push({
    path: `/flights/${id}/seats`,
    query: { passengers: passengers.value, leg: leg.value, trip: route.query.trip, ret: route.query.ret },
  })
}

async function reload() {
  store.searchParams.from       = from.value
  store.searchParams.to         = to.value
  store.searchParams.date       = route.query.date || store.searchParams.date
  store.searchParams.passengers = passengers.value
  await store.searchFlights()
}

async function searchFromQuery() {
  if (route.path !== '/flights') return
  if (route.query.trip && route.query.trip !== bookingStore.tripType) {
    bookingStore.tripType = route.query.trip
    bookingStore.returnDate = route.query.ret ?? null
  }
  if (route.query.from) {
    store.searchParams.from       = route.query.from
    store.searchParams.to         = route.query.to
    store.searchParams.date       = route.query.date
    store.searchParams.passengers = passengers.value
  }
  await store.searchFlights()
}

onMounted(searchFromQuery)
watch(() => route.fullPath, searchFromQuery)
</script>

<style scoped>
.flights-page { max-width: 900px; margin: 0 auto; padding: 32px 20px 60px; }

.page-header {
  display: flex; align-items: center; gap: 16px; margin-bottom: 28px;
}
.back-btn {
  width: 38px; height: 38px; display: flex; align-items: center; justify-content: center;
  background: var(--bg-card); border: 1px solid var(--border);
  border-radius: var(--radius-sm); color: var(--text-2);
  cursor: pointer; transition: var(--t); flex-shrink: 0;
}
.back-btn:hover { color: var(--text-1); background: var(--bg-card-hover); }

.route-summary { flex: 1; }
.step-pill {
  padding: 5px 12px; border-radius: 100px; font-size: 0.75rem; font-weight: 700;
  background: rgba(59,130,246,0.12); border: 1px solid rgba(59,130,246,0.3); color: #60a5fa;
  white-space: nowrap;
}
.outbound-chip {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px;
  padding: 10px 14px; margin: -12px 0 20px;
  border-radius: var(--radius-sm); border: 1px solid rgba(16,185,129,0.3);
  background: rgba(16,185,129,0.07); font-size: 0.82rem; color: var(--text-1);
}
.chip-label { font-size: 0.68rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: #34d399; }
.chip-meta { color: var(--text-2); font-size: 0.78rem; }
.flight-card.unavailable { opacity: 0.5; }
.flight-card.unavailable:hover { transform: none; background: var(--bg-card); }
.too-early { margin-top: 10px; font-size: 0.75rem; color: #fbbf24; }
.select-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.route-title { font-size: 1.3rem; font-weight: 700; letter-spacing: -0.02em; }
.route-meta  { font-size: 0.85rem; color: var(--text-2); margin-top: 2px; }

/* States */
.center-state {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 8px; min-height: 300px; text-align: center;
}
.state-icon  { font-size: 2.5rem; margin-bottom: 8px; }
.state-title { font-size: 1.1rem; font-weight: 600; }
.state-sub   { color: var(--text-2); font-size: 0.9rem; max-width: 320px; }

/* Results */
.results-info { font-size: 0.8rem; color: var(--text-3); margin-bottom: 14px; }
.flight-list  { display: flex; flex-direction: column; gap: 12px; }

/* Flight card */
.flight-card {
  padding: 20px 22px;
  transition: var(--t);
}
.flight-card:hover { background: var(--bg-card-hover); transform: translateY(-1px); }

.card-main {
  display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
}

/* Airline badge */
.airline-badge {
  display: flex; flex-direction: column; align-items: center;
  flex-shrink: 0; min-width: 70px;
}
.airline-code {
  width: 42px; height: 42px; border-radius: var(--radius-sm);
  background: linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%);
  display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: 0.95rem; letter-spacing: 0.03em; color: #fff;
  margin-bottom: 4px;
}
.flight-num  { font-size: 0.8rem; font-weight: 600; color: var(--text-1); }
.aircraft-type { font-size: 0.65rem; color: var(--text-3); text-align: center; }

/* Journey */
.journey {
  flex: 1; min-width: 260px;
  display: flex; align-items: center; gap: 10px;
}

.endpoint { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 70px; }
.endpoint.right { align-items: flex-end; }
.time { font-size: 1.3rem; font-weight: 700; letter-spacing: -0.02em; }
.city { font-size: 0.72rem; color: var(--text-2); text-align: center; white-space: nowrap; }
.code-tag {
  font-size: 0.65rem; font-weight: 700; letter-spacing: 0.08em;
  color: var(--color-primary); padding: 1px 6px;
  background: rgba(59,130,246,0.1); border-radius: 4px;
}

.duration-line { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; }
.dur-label { font-size: 0.72rem; color: var(--text-3); font-weight: 500; }
.line { display: flex; align-items: center; width: 100%; gap: 0; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--border-bright); flex-shrink: 0; }
.track { flex: 1; height: 1px; background: var(--border-bright); }
.plane-icon { flex-shrink: 0; color: var(--color-primary); }

/* Prices */
.prices {
  display: flex; align-items: center; gap: 12px; flex-shrink: 0;
  padding: 10px 14px; background: rgba(0,0,0,0.2); border-radius: var(--radius-sm);
  border: 1px solid var(--border);
}
.price-item { display: flex; flex-direction: column; gap: 2px; align-items: center; }
.price-sep  { width: 1px; height: 36px; background: var(--border); }
.price-class { font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.06em; }
.eco .price-class { color: #60a5fa; }
.biz .price-class { color: #fbbf24; }
.price-val  { font-size: 0.95rem; font-weight: 700; }
.seats-left { font-size: 0.65rem; color: var(--text-3); }

.select-btn {
  flex-shrink: 0; height: 42px; padding: 0 18px;
  display: flex; align-items: center; gap: 8px;
  font-size: 0.875rem; white-space: nowrap;
}

@media (max-width: 680px) {
  .flights-page { padding: 20px 14px 40px; }
  .page-header { flex-wrap: wrap; gap: 10px 12px; margin-bottom: 20px; }
  .route-summary { flex: 1 1 180px; min-width: 0; }
  .route-title { font-size: 1.15rem; }
  .step-pill { margin-left: 50px; }
  .flight-card { padding: 16px; }
  .card-main { flex-direction: column; align-items: stretch; gap: 14px; }
  /* Airline badge as one compact row instead of a tall column */
  .airline-badge { flex-direction: row; gap: 8px; }
  .airline-code { width: 34px; height: 34px; margin-bottom: 0; font-size: 0.8rem; }
  .journey { width: 100%; min-width: 0; }
  .endpoint { min-width: 0; }
  .prices { justify-content: space-around; }
  .select-btn { width: 100%; justify-content: center; }
}
</style>
