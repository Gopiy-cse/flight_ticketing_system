<template>
  <div class="confirmation-page">
    <div v-if="bookingStore.loading" class="page-state">
      <div class="spinner"></div>
      <p>Loading your booking…</p>
    </div>

    <div v-else-if="bookingStore.error && !booking" class="page-state">
      <p class="text-error">{{ bookingStore.error }}</p>
      <button class="btn btn-outline" @click="router.push('/')">Go Home</button>
    </div>

    <div v-else-if="booking" class="confirmation-container">
      <div class="success-banner">
        <div class="checkmark">
          <svg width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
        </div>
        <div>
          <h1 class="banner-title">Booking confirmed!</h1>
          <p class="banner-sub">
            {{ passCount }} boarding pass{{ passCount > 1 ? 'es' : '' }} ready ·
            {{ paxCount }} passenger{{ paxCount > 1 ? 's' : '' }} · {{ isRoundTrip ? 'Round trip' : 'One-way' }}
          </p>
        </div>
      </div>

      <!-- Booking summary -->
      <div class="summary glass">
        <div class="sum-cell">
          <div class="sum-label">Booking ref</div>
          <div class="sum-value ref">{{ booking.booking_ref }}</div>
        </div>
        <div class="sum-cell">
          <div class="sum-label">Total paid</div>
          <div class="sum-value price">{{ formatPrice(booking.total_price) }}</div>
        </div>
        <div class="sum-cell" v-if="booking.payment_last4">
          <div class="sum-label">Paid with</div>
          <div class="sum-value">{{ brandLabel }} •••• {{ booking.payment_last4 }}</div>
          <div class="sum-sub">{{ booking.payment_ref }}</div>
        </div>
        <div class="sum-cell">
          <div class="sum-label">Contact</div>
          <div class="sum-sub strong">{{ booking.passenger_email }}</div>
          <div class="sum-sub">{{ booking.passenger_phone }}</div>
        </div>
      </div>

      <!-- What the total paid for -->
      <div class="breakdown glass">
        <div class="sum-label">Price breakdown</div>
        <div v-for="line in priceLines" :key="line.label" class="bd-line">
          <span>{{ line.label }}</span><span>{{ formatPrice(line.amount) }}</span>
        </div>
        <div class="bd-line total"><span>Total paid</span><span>{{ formatPrice(booking.total_price) }}</span></div>
      </div>

      <!-- Boarding passes, grouped by leg -->
      <section v-for="leg in booking.legs" :key="leg.leg" class="leg-section">
        <h2 class="leg-title">
          <span class="leg-tag" :class="leg.leg">{{ leg.leg === 'return' ? 'Return' : 'Outbound' }}</span>
          {{ leg.flight.origin }} → {{ leg.flight.destination }} · {{ formatDate(leg.flight.departure_time) }}
        </h2>

        <div v-for="p in leg.passengers" :key="leg.leg + p.seat_number" class="boarding-pass">
          <div class="pass-header">
            <div class="airline-info">
              <div class="airline-logo">AI</div>
              <div>
                <div class="airline-name">Air India</div>
                <div class="pass-label">BOARDING PASS</div>
              </div>
            </div>
            <div class="booking-ref-block">
              <div class="ref-label">BOOKING REF</div>
              <div class="ref-code">{{ booking.booking_ref }}</div>
            </div>
          </div>

          <div class="pass-route">
            <div class="pass-city">
              <div class="pass-iata">{{ leg.flight.origin }}</div>
              <div class="pass-city-name">{{ leg.flight.origin_name }}</div>
              <div class="pass-time">{{ formatTime(leg.flight.departure_time) }}</div>
            </div>
            <div class="pass-route-mid">
              <div class="pass-flight-no">{{ leg.flight.flight_number }}</div>
              <div class="plane-trail">
                <div class="trail-dot"></div><div class="trail-line"></div>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" class="trail-icon">
                  <path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0010.5 2 1.5 1.5 0 009 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L12 19v-5.5l9 2.5z"/>
                </svg>
                <div class="trail-line"></div><div class="trail-dot"></div>
              </div>
              <div class="pass-duration">{{ formatDuration(leg.flight.departure_time, leg.flight.arrival_time) }}</div>
            </div>
            <div class="pass-city right">
              <div class="pass-iata">{{ leg.flight.destination }}</div>
              <div class="pass-city-name">{{ leg.flight.destination_name }}</div>
              <div class="pass-time">{{ formatTime(leg.flight.arrival_time) }}</div>
            </div>
          </div>

          <div class="pass-divider"><div class="notch left"></div><div class="dashes"></div><div class="notch right"></div></div>

          <div class="pass-details">
            <div class="detail-cell wide">
              <div class="detail-label">Passenger</div>
              <div class="detail-value">{{ p.passenger_name }}</div>
            </div>
            <div class="detail-cell">
              <div class="detail-label">Seat</div>
              <div class="detail-value"><span class="seat-chip">{{ p.seat_number }}</span></div>
            </div>
            <div class="detail-cell">
              <div class="detail-label">Class</div>
              <div class="detail-value" :class="p.seat_class">{{ p.seat_class === 'business' ? 'Business' : 'Economy' }}</div>
            </div>
            <div class="detail-cell">
              <div class="detail-label">Date</div>
              <div class="detail-value">{{ formatShortDate(leg.flight.departure_time) }}</div>
            </div>
            <div class="detail-cell">
              <div class="detail-label">Boards</div>
              <div class="detail-value">{{ formatTime(boardingTime(leg.flight.departure_time)) }}</div>
            </div>
            <div class="detail-cell">
              <div class="detail-label">Baggage</div>
              <div class="detail-value">{{ p.bag_kg }} kg</div>
            </div>
            <div class="detail-cell">
              <div class="detail-label">Meal</div>
              <div class="detail-value">{{ mealText(p) }}</div>
            </div>
            <div class="detail-cell">
              <div class="detail-label">Status</div>
              <div class="detail-value status-confirmed"><span class="status-dot"></span>Confirmed</div>
            </div>
          </div>

          <div class="pass-barcode">
            <div class="barcode-art" aria-hidden="true">
              <span v-for="n in 48" :key="n" class="bar" :style="barStyle(n, booking.booking_ref + leg.leg + p.seat_number)"></span>
            </div>
            <div class="barcode-text">{{ booking.booking_ref }} · {{ leg.flight.flight_number }} · {{ p.seat_number }}</div>
          </div>
        </div>
      </section>

      <div class="actions">
        <button class="btn btn-outline" @click="printPass">
          <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" style="margin-right:6px">
            <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
          </svg>
          Print passes
        </button>
        <button class="btn btn-primary" @click="bookAnother">Book another flight</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBookingStore } from '@/stores/bookingStore'
import { BRAND_LABEL } from '@/utils/card'

const route = useRoute()
const router = useRouter()
const bookingStore = useBookingStore()

const booking    = computed(() => bookingStore.booking)
const isRoundTrip = computed(() => booking.value?.legs.length > 1)
const paxCount   = computed(() => booking.value?.legs[0].passengers.length ?? 0)
const passCount  = computed(() => booking.value?.legs.reduce((n, l) => n + l.passengers.length, 0) ?? 0)
const brandLabel = computed(() => BRAND_LABEL[booking.value?.payment_brand] ?? 'Card')

const priceLines = computed(() => {
  const pax = booking.value?.legs.flatMap(l => l.passengers) ?? []
  const sum = fn => pax.reduce((s, p) => s + fn(p), 0)
  const addonSum = kind => sum(p => (p.addons ?? []).filter(a => a.kind === kind).reduce((s, a) => s + a.price, 0))
  return [
    { label: `Fares · ${pax.length} ticket${pax.length > 1 ? 's' : ''}`, amount: sum(p => Number(p.price) - (p.seat_fee ?? 0)) },
    { label: 'Seat choices', amount: sum(p => p.seat_fee ?? 0) },
    { label: 'Meals', amount: addonSum('meal') },
    { label: 'Extra baggage', amount: addonSum('bag') },
  ].filter((l, i) => i === 0 || l.amount > 0)
})

function mealText(p) {
  const meal = p.addons?.find(a => a.kind === 'meal')
  if (meal) return meal.label.replace(/ meal$/, '')
  return p.seat_class === 'business' ? "Chef's choice" : 'None'
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
}
function formatDate(ts) {
  return new Date(ts).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}
function formatShortDate(ts) {
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
function formatDuration(dep, arr) {
  const mins = Math.round((new Date(arr) - new Date(dep)) / 60000)
  return `${Math.floor(mins / 60)}h ${mins % 60}m`
}
function formatPrice(n) {
  return '₹' + Number(n).toLocaleString('en-IN')
}
function boardingTime(dep) {
  return new Date(new Date(dep).getTime() - 40 * 60000)
}

function barStyle(n, key) {
  let h = 0
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const seed = ((n + h) * 2654435761) >>> 0
  return { width: (seed % 3) + 1 + 'px', opacity: seed % 10 > 7 ? 0.3 : 1 }
}

function printPass() { window.print() }

function bookAnother() {
  bookingStore.clear()
  router.push('/')
}

onMounted(async () => {
  const ref = route.params.ref
  if (!booking.value || booking.value.booking_ref !== ref) await bookingStore.fetchBooking(ref)
})
</script>

<style scoped>
.confirmation-page { min-height: calc(100vh - 60px); padding: 28px 24px 60px; background: var(--bg-page); } /* .main already pads for the navbar */
.page-state { min-height: 60vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; color: var(--text-2); }
.text-error { color: #f87171; }
.confirmation-container { max-width: 720px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px; }

.success-banner {
  display: flex; align-items: center; gap: 20px; padding: 24px 28px; border-radius: 16px;
  background: rgba(16,185,129,0.08); border: 1px solid rgba(16,185,129,0.25);
}
.checkmark {
  width: 52px; height: 52px; border-radius: 50%; flex-shrink: 0;
  background: rgba(16,185,129,0.2); border: 2px solid #10b981;
  display: flex; align-items: center; justify-content: center; color: #10b981;
}
.banner-title { font-size: 1.3rem; font-weight: 800; color: var(--text-1); margin: 0 0 4px; }
.banner-sub { color: var(--text-2); font-size: 0.85rem; margin: 0; }

/* Summary */
.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 18px 24px; padding: 20px 24px; }
.sum-label { font-size: 0.62rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-3); margin-bottom: 6px; }
.sum-value { font-size: 1rem; font-weight: 800; color: var(--text-1); }
.sum-value.ref { font-family: monospace; font-size: 1.3rem; letter-spacing: 0.05em; }
.sum-value.price { color: #60a5fa; font-size: 1.2rem; }
.sum-sub { font-size: 0.75rem; color: var(--text-3); margin-top: 2px; word-break: break-all; }
.sum-sub.strong { color: var(--text-2); font-size: 0.82rem; }

/* Legs */
.leg-section { display: flex; flex-direction: column; gap: 16px; }
.leg-title { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 0.95rem; font-weight: 700; color: var(--text-1); margin: 8px 0 0; }
.leg-tag { font-size: 0.65rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; padding: 3px 9px; border-radius: 100px; background: rgba(59,130,246,0.15); color: #60a5fa; }
.leg-tag.return { background: rgba(16,185,129,0.12); color: #34d399; }

/* Boarding pass */
.boarding-pass {
  border-radius: 20px; overflow: hidden;
  background: linear-gradient(145deg, #0f172a 0%, #1e293b 100%);
  border: 1px solid rgba(99,102,241,0.3);
  box-shadow: 0 20px 60px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.03);
  break-inside: avoid;
}
.pass-header {
  display: flex; align-items: center; justify-content: space-between; padding: 20px 28px 16px;
  background: linear-gradient(135deg, #1e3a5f 0%, #1a1f3a 100%); border-bottom: 1px solid rgba(99,102,241,0.2);
}
.airline-info { display: flex; align-items: center; gap: 14px; }
.airline-logo {
  width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, #f97316, #dc2626);
  display: flex; align-items: center; justify-content: center; font-size: 1.05rem; font-weight: 900; color: #fff;
}
.airline-name { font-size: 1rem; font-weight: 700; color: #fff; }
.pass-label { font-size: 0.65rem; letter-spacing: 0.15em; color: rgba(255,255,255,0.4); }
.booking-ref-block { text-align: right; }
.ref-label { font-size: 0.65rem; letter-spacing: 0.12em; color: rgba(255,255,255,0.4); margin-bottom: 4px; }
.ref-code { font-size: 1.25rem; font-weight: 900; color: #fff; letter-spacing: 0.05em; font-family: monospace; }

.pass-route { display: flex; align-items: center; padding: 20px 28px 16px; gap: 12px; }
.pass-city { min-width: 90px; }
.pass-city.right { text-align: right; }
.pass-iata { font-size: 2.2rem; font-weight: 900; color: #fff; line-height: 1; }
.pass-city-name { font-size: 0.72rem; color: rgba(255,255,255,0.5); margin-top: 4px; }
.pass-time { font-size: 1rem; font-weight: 700; color: rgba(255,255,255,0.8); margin-top: 4px; }
.pass-route-mid { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.pass-flight-no, .pass-duration { font-size: 0.72rem; color: rgba(255,255,255,0.4); letter-spacing: 0.08em; }
.plane-trail { display: flex; align-items: center; width: 100%; }
.trail-dot { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,0.3); flex-shrink: 0; }
.trail-line { flex: 1; height: 1px; background: rgba(255,255,255,0.15); }
.trail-icon { color: #60a5fa; flex-shrink: 0; }

.pass-divider { display: flex; align-items: center; margin: 0 -1px; }
.notch { width: 24px; height: 24px; border-radius: 50%; background: var(--bg-page); border: 1px solid rgba(99,102,241,0.3); flex-shrink: 0; }
.notch.left { margin-left: -12px; border-left-color: transparent; }
.notch.right { margin-right: -12px; border-right-color: transparent; }
.dashes { flex: 1; border-top: 2px dashed rgba(99,102,241,0.25); margin: 0 4px; }

/* Breakdown */
.breakdown { padding: 18px 24px; display: flex; flex-direction: column; gap: 6px; }
.bd-line { display: flex; justify-content: space-between; font-size: 0.85rem; color: var(--text-2); }
.bd-line.total { margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--border); font-weight: 800; color: var(--text-1); }

.pass-details { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1px; background: rgba(255,255,255,0.04); }
.detail-cell { padding: 14px 20px; background: linear-gradient(145deg, #0f172a 0%, #1e293b 100%); }
.detail-cell.wide { grid-column: span 1; }
.detail-label { font-size: 0.6rem; letter-spacing: 0.12em; color: rgba(255,255,255,0.3); text-transform: uppercase; margin-bottom: 6px; }
.detail-value { font-size: 0.9rem; font-weight: 700; color: #fff; overflow-wrap: anywhere; }
.detail-value.business { color: #fbbf24; }
.detail-value.economy { color: #60a5fa; }
.seat-chip {
  background: rgba(99,102,241,0.25); border: 1px solid rgba(99,102,241,0.4); color: #a5b4fc;
  padding: 2px 8px; border-radius: 4px; font-size: 0.85rem; font-weight: 800; font-family: monospace;
}
.status-confirmed { display: flex; align-items: center; gap: 6px; color: #34d399; }
.status-dot { width: 7px; height: 7px; border-radius: 50%; background: #10b981; flex-shrink: 0; }

.pass-barcode {
  padding: 16px 28px 20px; background: rgba(255,255,255,0.02); border-top: 1px solid rgba(99,102,241,0.15);
  display: flex; flex-direction: column; align-items: center; gap: 8px;
}
.barcode-art { display: flex; align-items: flex-end; gap: 1px; height: 44px; }
.bar { background: rgba(255,255,255,0.7); height: 100%; border-radius: 1px; }
.barcode-text { font-family: monospace; font-size: 0.72rem; letter-spacing: 0.2em; color: rgba(255,255,255,0.3); }

.actions { display: flex; gap: 12px; flex-wrap: wrap; }
.actions .btn { flex: 1; min-width: 160px; padding: 13px 20px; font-size: 0.95rem; }

@media (max-width: 560px) {
  .confirmation-page { padding: 18px 14px 40px; }
  .success-banner { padding: 18px; gap: 14px; }
  .summary { grid-template-columns: 1fr 1fr; padding: 18px; gap: 16px; }
  .breakdown { padding: 16px 18px; }
  .pass-details { grid-template-columns: repeat(2, 1fr); }
  .pass-iata { font-size: 1.7rem; }
  .pass-header, .pass-route { padding-left: 18px; padding-right: 18px; }
}

@media print {
  .confirmation-page { background: white !important; padding: 0 !important; }
  .success-banner, .summary, .breakdown, .actions { display: none !important; }
  .boarding-pass { box-shadow: none !important; border: 1px solid #ccc !important; margin-bottom: 12px; }
}
</style>
