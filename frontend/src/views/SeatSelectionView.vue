<template>
  <div class="seat-selection">
    <!-- Loading -->
    <div v-if="loading" class="page-state">
      <div class="spinner"></div>
      <p>Loading flight details…</p>
    </div>

    <!-- Error -->
    <div v-else-if="error" class="page-state">
      <p class="text-error">{{ error }}</p>
      <button class="btn btn-outline" @click="router.back()">Go Back</button>
    </div>

    <!-- Main -->
    <template v-else-if="flight">
      <!-- Header -->
      <header class="sel-header">
        <button class="btn-back" @click="router.back()">
          <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path d="M15 18l-6-6 6-6"/>
          </svg>
        </button>
        <div class="header-info">
          <h1 class="header-title">{{ flight.origin }} → {{ flight.destination }}</h1>
          <span class="header-sub">
            {{ formatDate(flight.departure_time) }} ·
            {{ flight.flight_number }} ·
            {{ passengers }} passenger{{ passengers > 1 ? 's' : '' }}
          </span>
        </div>
        <div class="header-badges">
          <span v-if="bookingStore.isRoundTrip" class="leg-pill" :class="leg">
            {{ leg === 'return' ? 'Return · step 2 of 2' : 'Outbound · step 1 of 2' }}
          </span>
        </div>
      </header>

      <!-- Body: 3-column layout -->
      <div class="sel-body">

        <!-- Left: 3D Plane Viewer -->
        <section ref="viewerPanel" class="viewer-panel">
          <div class="panel-title">
            <span>3D Plane View</span>
            <div class="view-toggle">
              <button
                class="toggle-btn"
                :class="{ active: viewMode === 'exterior' }"
                @click="setExterior"
              >Exterior</button>
              <button
                class="toggle-btn"
                :class="{ active: viewMode === 'pov' }"
                @click="setPov"
                :disabled="!povSeat"
              >Seat POV</button>
            </div>
          </div>

          <div class="viewer-wrap">
            <PlaneViewer3D
              ref="viewer3d"
              :seats="seats"
              :selected-seat="povSeat"
              :mode="viewMode"
              @exit-pov="setExterior"
              @enter-pov="setPov"
              @pick-seat="pinnedSeat = $event"
            />
          </div>

          <!-- POV hint -->
          <div class="pov-hint">
            <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>
            </svg>
            <template v-if="viewMode === 'pov' && touchUi">
              Tap any seat on the map to look from it, or use ‹ › above
            </template>
            <template v-else-if="viewMode === 'pov'">
              Hover any seat on the map to preview its view, click to keep it, or use ‹ › above
            </template>
            <template v-else>
              Click "Seat POV" to see the cabin from any seat, booked or free
            </template>
          </div>
        </section>

        <!-- Center: Seat Map -->
        <section class="map-panel">
          <div class="panel-title">
            <span>Select Seats</span>
            <span class="sel-count">{{ bookingStore.selectedSeats.length }} / {{ passengers }}</span>
          </div>

          <div v-if="seatHint" class="seat-hint" role="status">{{ seatHint }}</div>

          <div class="seat-map-scroll">
            <SeatMap
              :seats="seats"
              :selected-seats="bookingStore.selectedSeats"
              :max-passengers="passengers"
              @toggle="onSeatToggle"
              @pick="onSeatPick"
              @hover="mapHoverSeat = $event"
            />
          </div>
        </section>

        <!-- Right: Booking Panel -->
        <section class="booking-panel">
          <div class="panel-title"><span>Your Selection</span></div>

          <!-- Empty state -->
          <div v-if="!bookingStore.selectedSeats.length" class="empty-selection">
            <svg width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24" opacity="0.3">
              <path d="M5 10v7a2 2 0 002 2h10a2 2 0 002-2v-7M12 3v10m-4-4l4 4 4-4"/>
            </svg>
            <p>No seats selected</p>
            <p class="hint-text">Pick {{ passengers }} seat{{ passengers > 1 ? 's' : '' }} from the map</p>
          </div>

          <!-- Selected seats list -->
          <div v-else class="selected-list">
            <div
              v-for="seat in bookingStore.selectedSeats"
              :key="seat.id"
              class="selected-item"
              @mouseenter="hoveredSeat = seat"
              @mouseleave="hoveredSeat = null"
            >
              <div class="seat-info">
                <span class="seat-number" :class="seat.seat_class === 'business' ? 'biz' : 'eco'">
                  {{ seat.seat_number }}
                </span>
                <div class="seat-details">
                  <span class="seat-class-label">
                    {{ seat.seat_class === 'business' ? 'Business' : 'Economy' }}
                  </span>
                  <span class="seat-window">
                    {{ seatFeature(seat) }}
                  </span>
                  <span v-if="seat.seat_fee" class="seat-extra">
                    incl. {{ formatPrice(seat.seat_fee) }} seat choice
                  </span>
                </div>
              </div>
              <div class="seat-right">
                <span class="seat-price">{{ formatPrice(seat.price) }}</span>
                <button class="remove-btn" @click="bookingStore.toggleSeat(seat)" title="Remove">×</button>
              </div>
            </div>
          </div>

          <!-- Price breakdown -->
          <div v-if="bookingStore.selectedSeats.length" class="price-breakdown">
            <div class="price-row">
              <span>{{ bookingStore.selectedSeats.length }} × fare</span>
              <span>{{ formatPrice(totalPrice - totalSeatFees) }}</span>
            </div>
            <div v-if="totalSeatFees" class="price-row">
              <span>Seat choices</span>
              <span>{{ formatPrice(totalSeatFees) }}</span>
            </div>
            <div class="price-row total">
              <span>Total</span>
              <span>{{ formatPrice(totalPrice) }}</span>
            </div>
          </div>

          <!-- Actions -->
          <div class="panel-actions">
            <!-- Touch screens can't hover, so a tapped seat's details show here, next to the buttons -->
            <SeatDetails
              v-if="touchUi && tappedSeat?.features"
              class="tap-details"
              compact closable
              :seat="tappedSeat"
              :selected="bookingStore.isSeatSelected(tappedSeat.seat_number)"
              @close="tappedSeat = null"
            />
            <button
              v-if="bookingStore.selectedSeats.length"
              class="btn btn-outline w-full pov-btn"
              @click="viewPov"
            >
              <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" style="flex-shrink:0">
                <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
              </svg>
              View POV
            </button>

            <div v-if="holdError" class="hold-error">{{ holdError }}</div>

            <button
              class="btn btn-primary w-full"
              :disabled="bookingStore.selectedSeats.length !== passengers || holding"
              @click="proceed"
            >
              <span v-if="holding">Holding your seats…</span>
              <span v-else-if="bookingStore.selectedSeats.length !== passengers">
                Select {{ passengers - bookingStore.selectedSeats.length }} more seat{{ passengers - bookingStore.selectedSeats.length > 1 ? 's' : '' }}
              </span>
              <span v-else-if="needsReturnLeg">Continue to return flight →</span>
              <span v-else>Proceed to booking →</span>
            </button>
            <p v-if="!needsReturnLeg && bookingStore.selectedSeats.length === passengers" class="seats-needed-hint">
              Seats are held for 10 minutes while you pay
            </p>

            <p v-if="bookingStore.selectedSeats.length !== passengers" class="seats-needed-hint">
              {{ passengers - bookingStore.selectedSeats.length }} more seat{{ passengers - bookingStore.selectedSeats.length > 1 ? 's' : '' }} needed
            </p>
          </div>
        </section>

      </div><!-- end sel-body -->
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PlaneViewer3D from '@/components/PlaneViewer3D.vue'
import SeatMap from '@/components/SeatMap.vue'
import SeatDetails from '@/components/SeatDetails.vue'
import { useFlightStore } from '@/stores/flightStore'
import { useBookingStore } from '@/stores/bookingStore'
import api from '@/api'

const route = useRoute()
const router = useRouter()
const flightStore = useFlightStore()
const bookingStore = useBookingStore()

const flightId = Number(route.params.id)
const passengers = Number(route.query.passengers || bookingStore.passengers || 1)
const leg = route.query.leg === 'return' ? 'return' : 'outbound'
const holding = ref(false)
const holdError = ref(null)
const seatHint = ref(null)
const needsReturnLeg = computed(() => bookingStore.isRoundTrip && leg === 'outbound')

const flight  = computed(() => flightStore.selectedFlight)
const seats   = ref([])
const loading = ref(true)
const error   = ref(null)
const viewMode   = ref('exterior')
const hoveredSeat = ref(null)
const viewer3d   = ref(null)
const viewerPanel = ref(null)
const pinnedSeat   = ref(null)  // any seat chosen to look from, booked or not
const mapHoverSeat = ref(null)  // seat under the pointer on the map; previews while in POV
const touchUi = window.matchMedia('(hover: none)').matches
const tappedSeat = ref(null)    // last seat tapped on a touch screen, whose details are shown

// Removing a hovered seat unmounts it before mouseleave fires, so ignore a stale hover.
const povSeat = computed(() => {
  if (viewMode.value === 'pov' && mapHoverSeat.value) return mapHoverSeat.value
  const h = hoveredSeat.value
  const stillSelected = h && bookingStore.selectedSeats.some(s => s.id === h.id)
  return (stillSelected ? h : null) || pinnedSeat.value || bookingStore.selectedSeats[0] || seats.value[0] || null
})
const totalPrice = computed(() => bookingStore.selectedSeats.reduce((s, seat) => s + Number(seat.price), 0))
const totalSeatFees = computed(() => bookingStore.selectedSeats.reduce((s, seat) => s + Number(seat.seat_fee || 0), 0))

function formatDate(ts) {
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
}
function formatPrice(n) {
  return '₹' + Number(n).toLocaleString('en-IN')
}
function seatFeature(seat) {
  const f = seat.features
  if (!f) return ''
  const pos = f.position.charAt(0).toUpperCase() + f.position.slice(1)
  return [pos, f.exit_row ? 'Exit row' : f.extra_legroom && 'Extra legroom'].filter(Boolean).join(' · ')
}

function setExterior() {
  viewMode.value = 'exterior'
}
function setPov() {
  if (povSeat.value) viewMode.value = 'pov'
}

// On stacked layouts the viewer can be scrolled out of sight, so bring it back into view
function viewPov() {
  pinnedSeat.value = bookingStore.selectedSeats[0]
  setPov()
  viewerPanel.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

function onSeatPick(seat) {
  if (viewMode.value === 'pov') pinnedSeat.value = seat
  if (touchUi) tappedSeat.value = seat
}

// Click a free seat to select it, click a selected seat again to remove it
function onSeatToggle(seat) {
  holdError.value = null
  seatHint.value = null
  const already = bookingStore.isSeatSelected(seat.seat_number)
  if (!already && bookingStore.selectedSeats.length >= passengers) {
    if (passengers === 1) {
      // Single traveller: picking another seat moves the selection there
      bookingStore.toggleSeat(bookingStore.selectedSeats[0])
    } else {
      seatHint.value = `You've picked all ${passengers} seats. Click a green seat to remove it, then pick ${seat.seat_number}.`
      return
    }
  }
  bookingStore.toggleSeat(seat)
}

async function loadSeats() {
  const res = await api.getSeats(flightId)
  seats.value = res.data // priced by the server, including the seat-choice surcharge
  if (tappedSeat.value) tappedSeat.value = seats.value.find(s => s.id === tappedSeat.value.id) ?? null
}

async function proceed() {
  if (bookingStore.selectedSeats.length !== passengers) return
  if (needsReturnLeg.value) {
    const f = flight.value
    router.push({
      path: '/flights',
      query: {
        from: f.destination, to: f.origin, date: bookingStore.returnDate || route.query.ret,
        passengers, trip: 'round_trip', leg: 'return', ret: bookingStore.returnDate || route.query.ret,
      },
    })
    return
  }
  holding.value = true
  holdError.value = null
  const res = await bookingStore.createHold()
  holding.value = false
  if (res.ok) return router.push('/booking')

  holdError.value = bookingStore.error
  // Drop seats someone else grabbed, on whichever leg they were, then refresh this map
  for (const { leg: l, seat_number } of res.unavailable) {
    bookingStore.legs[l].seats = bookingStore.legs[l].seats.filter(s => s.seat_number !== seat_number)
  }
  if (res.unavailable.some(u => u.leg !== leg)) {
    holdError.value += ' Go back to re-pick your outbound seats.'
  }
  await loadSeats()
}

onMounted(async () => {
  try {
    if (route.query.trip && route.query.trip !== bookingStore.tripType) {
      bookingStore.tripType = route.query.trip
      if (route.query.ret) bookingStore.returnDate = route.query.ret
    }
    if (leg === 'return' && !bookingStore.legs.outbound.seats.length) {
      error.value = 'Your outbound seat selection was lost. Please start your search again.'
      return
    }
    if (!flight.value || flight.value.id !== flightId) {
      await flightStore.fetchFlight(flightId)
    }
    bookingStore.setLeg(leg, flightStore.selectedFlight)
    await loadSeats()
  } catch (e) {
    error.value = 'Failed to load flight data. Please try again.'
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
/* Fill exactly one screen so the panels scroll inside and the 3D view stays landscape */
.seat-selection {
  height: calc(100vh - 60px); /* .main already pads for the 60px navbar */
  display: flex;
  flex-direction: column;
}

/* Page state (loading / error) */
.page-state {
  flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 16px;
  color: var(--text-2);
}
.text-error { color: #f87171; }

/* Header */
.sel-header {
  display: flex; align-items: center; gap: 14px;
  padding: 14px 24px;
  background: rgba(6,11,24,0.95);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(12px);
  position: sticky; top: 60px; z-index: 10;
}
.btn-back {
  display: flex; align-items: center; justify-content: center;
  width: 36px; height: 36px; border-radius: 8px;
  border: 1px solid var(--border); background: transparent;
  color: var(--text-2); cursor: pointer; flex-shrink: 0;
  transition: all 0.15s ease;
}
.btn-back:hover { background: rgba(255,255,255,0.06); color: var(--text-1); }
.header-info { flex: 1; min-width: 0; }
.header-title { font-size: 1.1rem; font-weight: 700; color: var(--text-1); margin: 0; white-space: nowrap; }
.header-sub   { font-size: 0.78rem; color: var(--text-2); }
.header-badges { display: flex; gap: 8px; }

/* Body: 3-column */
.sel-body {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 320px 280px;
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
  gap: 0;
  overflow: hidden;
}

/* Shared panel styles */
.viewer-panel,
.map-panel,
.booking-panel {
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--border);
  overflow: hidden;
}
.booking-panel { border-right: none; }

.panel-title {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 16px;
  font-size: 0.78rem; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.05em; color: var(--text-2);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

/* Viewer panel */
.viewer-wrap {
  flex: 1;
  position: relative;
  min-height: 400px;
}

.view-toggle {
  display: flex; gap: 2px;
  background: rgba(255,255,255,0.04); border-radius: 6px; padding: 2px;
}
.toggle-btn {
  padding: 3px 10px; border-radius: 4px; border: none;
  font-size: 0.72rem; font-weight: 600; cursor: pointer;
  background: transparent; color: var(--text-2);
  transition: all 0.15s ease;
}
.toggle-btn.active  { background: var(--color-primary); color: #fff; }
.toggle-btn.disabled { opacity: 0.4; cursor: not-allowed; }
.toggle-btn:disabled { opacity: 0.4; cursor: not-allowed; }

.pov-hint {
  display: flex; align-items: center; gap: 6px;
  padding: 8px 14px;
  font-size: 0.72rem; color: var(--text-3);
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}

/* Map panel */
.seat-hint {
  margin: 10px 12px 0; padding: 8px 10px; border-radius: 8px;
  background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.3);
  color: #fbbf24; font-size: 0.75rem; flex-shrink: 0;
}
.seat-map-scroll {
  flex: 1;
  overflow-y: auto;
}
.seat-map-scroll::-webkit-scrollbar { width: 4px; }
.seat-map-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }

.sel-count {
  font-size: 0.75rem; color: var(--color-primary);
  background: rgba(59,130,246,0.1); padding: 2px 8px; border-radius: 10px;
}

/* Booking panel */
.booking-panel {
  background: rgba(255,255,255,0.01);
  overflow-y: auto;
}

.empty-selection {
  flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 8px;
  padding: 40px 20px;
  color: var(--text-3);
  text-align: center;
}
.hint-text { font-size: 0.75rem; color: var(--text-3); }

.selected-list { padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }

.selected-item {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 12px; border-radius: 8px;
  background: rgba(255,255,255,0.03);
  border: 1px solid var(--border);
  transition: border-color 0.15s ease;
  cursor: default;
}
.selected-item:hover { border-color: rgba(59,130,246,0.3); }

.seat-info  { display: flex; align-items: center; gap: 10px; }
.seat-number {
  font-size: 0.95rem; font-weight: 800; min-width: 42px;
  text-align: center; padding: 4px 6px; border-radius: 6px;
}
.seat-number.biz { background: rgba(245,158,11,0.15); color: #fbbf24; }
.seat-number.eco { background: rgba(59,130,246,0.12); color: #60a5fa; }

.seat-details { display: flex; flex-direction: column; gap: 2px; }
.seat-class-label { font-size: 0.75rem; font-weight: 600; color: var(--text-1); }
.seat-window { font-size: 0.68rem; color: var(--text-3); }
.seat-extra  { font-size: 0.64rem; color: #c4b5fd; }
.tap-details { margin-bottom: 10px; }

.seat-right { display: flex; align-items: center; gap: 8px; }
.seat-price { font-size: 0.82rem; font-weight: 700; color: var(--color-primary); }
.remove-btn {
  width: 20px; height: 20px; border-radius: 50%;
  border: 1px solid rgba(248,113,113,0.3);
  background: transparent; color: #f87171;
  font-size: 1rem; line-height: 1; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.15s ease;
}
.remove-btn:hover { background: rgba(248,113,113,0.15); }

/* Price breakdown */
.price-breakdown {
  margin: 0 12px 12px;
  padding: 12px; border-radius: 8px;
  background: rgba(255,255,255,0.02);
  border: 1px solid var(--border);
}
.price-row {
  display: flex; justify-content: space-between;
  font-size: 0.78rem; color: var(--text-2);
  padding: 3px 0;
}
.price-row.total {
  margin-top: 8px; padding-top: 8px;
  border-top: 1px solid var(--border);
  font-weight: 700; font-size: 0.9rem;
  color: var(--text-1);
}

/* Panel actions */
.panel-actions {
  padding: 12px;
  margin-top: auto;
  border-top: 1px solid var(--border);
}
.w-full { width: 100%; }
.pov-btn { margin-bottom: 10px; }
.hold-error {
  margin-bottom: 10px; padding: 8px 10px; border-radius: 8px;
  background: rgba(248,113,113,0.1); border: 1px solid rgba(248,113,113,0.3);
  color: #f87171; font-size: 0.75rem;
}
.leg-pill {
  padding: 4px 10px; border-radius: 100px; font-size: 0.72rem; font-weight: 700; white-space: nowrap;
  background: rgba(59,130,246,0.12); border: 1px solid rgba(59,130,246,0.3); color: #60a5fa;
}
.leg-pill.return { background: rgba(16,185,129,0.1); border-color: rgba(16,185,129,0.3); color: #34d399; }
.seats-needed-hint {
  font-size: 0.72rem; color: var(--text-3);
  text-align: center; margin-top: 8px;
}

/* Responsive */
@media (max-width: 1024px) {
  .seat-selection { height: auto; min-height: calc(100vh - 60px); }
  .sel-body { grid-template-columns: 1fr 280px; grid-template-rows: auto; overflow: visible; }
  .viewer-panel { grid-column: 1 / 3; grid-row: 1; height: 380px; scroll-margin-top: 130px; }
  .viewer-wrap  { min-height: 0; }
  .map-panel    { grid-column: 1 / 2; grid-row: 2; }
  /* The map is long, so keep the selection and its buttons in view beside it (124px = navbar + header) */
  .booking-panel {
    grid-column: 2 / 3; grid-row: 2;
    align-self: start; position: sticky; top: 124px; max-height: calc(100vh - 124px);
  }
}
@media (max-width: 700px) {
  .sel-header { padding: 10px 14px; gap: 10px; flex-wrap: wrap; }
  .header-info { flex: 1 1 230px; }
  .header-badges { margin-left: 46px; }
  .viewer-panel { scroll-margin-top: 180px; }
  .sel-body { display: flex; flex-direction: column; }
  .viewer-panel { height: 340px; flex-shrink: 0; }
  /* One page scroll: the full map, then the selection, with its buttons pinned to the bottom of the screen */
  .booking-panel { display: contents; }
  .panel-actions {
    position: sticky; bottom: 0; z-index: 5;
    display: flex; flex-wrap: wrap; gap: 8px;
    background: rgba(6,11,24,0.96); backdrop-filter: blur(12px);
  }
  .panel-actions > .btn { flex: 1 1 0; white-space: nowrap; padding: 12px 14px; font-size: 0.88rem; }
  .panel-actions > .pov-btn { flex: 0 0 auto; width: auto; margin-bottom: 0; }
  .hold-error, .seats-needed-hint, .tap-details { flex-basis: 100%; margin: 0; }
}
</style>
