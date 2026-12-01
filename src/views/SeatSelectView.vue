<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '../api/client'
import { MAX_PASSENGERS, useBookingStore } from '../stores/booking'
import type { Seat } from '../types'
import { cityOf, fmtDate, fmtTime, money } from '../utils/format'

const route = useRoute()
const router = useRouter()
const store = useBookingStore()
const error = ref('')
const holding = ref(false)
const flightId = Number(route.params.id)
// three.js is heavy, so it loads only when this page opens
const Cabin3D = defineAsyncComponent(() => import('../components/Cabin3D.vue'))
const Aircraft3D = defineAsyncComponent(() => import('../components/Aircraft3D.vue'))
const scene = ref<'exterior' | 'cabin'>('exterior')
const view = ref<'3d' | '2d'>('3d')
const seatView = ref<Seat | null>(null)

onMounted(async () => {
  try {
    await store.load(flightId)
  } catch (e: any) {
    error.value = e.message
  }
})

// group seats into rows for the temporary 2D cabin
const rows = computed(() => {
  const map = new Map<number, Seat[]>()
  for (const s of store.seats) {
    if (!map.has(s.row)) map.set(s.row, [])
    map.get(s.row)!.push(s)
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0])
})

function pick(seat: Seat) {
  error.value = ''
  if (!store.toggle(seat) && seat.status === 'AVAILABLE') {
    error.value = `You can select up to ${MAX_PASSENGERS} seats per booking.`
  }
}

function showSeatView(seat: Seat) {
  scene.value = 'cabin'
  view.value = '3d'
  seatView.value = seat
}

function showAircraft() {
  seatView.value = null
  scene.value = 'exterior'
}

async function hold() {
  error.value = ''
  holding.value = true
  try {
    const booking = await store.hold()
    store.reset()
    router.push({ name: 'checkout', params: { id: booking.id } })
  } catch (e: any) {
    error.value = e.message
    if (e instanceof ApiError && e.status === 409) await store.load(flightId) // refresh the map
  } finally {
    holding.value = false
  }
}
</script>

<template>
  <p v-if="store.loading && !store.flight" class="muted">Loading cabin…</p>
  <template v-if="store.flight">
    <div class="trip-head">
      <h1>{{ cityOf(store.flight.origin) }} → {{ cityOf(store.flight.destination) }}</h1>
      <p class="muted">
        {{ store.flight.flight_number }} · {{ fmtDate(store.flight.departure_time) }} ·
        {{ fmtTime(store.flight.departure_time) }} – {{ fmtTime(store.flight.arrival_time) }}
      </p>
    </div>

    <div class="seat-layout">
      <section class="card cabin">
        <Transition name="scene-dive" mode="out-in">
          <Aircraft3D
            v-if="scene === 'exterior'"
            key="aircraft-exterior"
            @enter-cabin="scene = 'cabin'"
          />
          <div v-else key="cabin-booking" class="cabin-stage">
            <div class="legend">
              <span><i class="dot available"></i> Available</span>
              <span><i class="dot selected"></i> Selected</span>
              <span><i class="dot taken"></i> Taken</span>
              <span><i class="dot business"></i> Business</span>
              <button type="button" class="btn ghost small" @click="showAircraft">Aircraft exterior</button>
              <button type="button" class="btn ghost small view-toggle" @click="view = view === '3d' ? '2d' : '3d'">
                {{ view === '3d' ? 'Switch to 2D' : 'Switch to 3D' }}
              </button>
            </div>
            <Cabin3D
              v-if="view === '3d'"
              :seats="store.seats"
              :selected-ids="store.selectedIds"
              :seat-view="seatView"
              @select="pick"
              @exit-seat-view="seatView = null"
            />
            <div v-else class="cabin-scroll">
              <div v-for="[row, seats] in rows" :key="row" class="seat-row">
                <span class="row-no">{{ row }}</span>
                <template v-for="s in seats" :key="s.id">
                  <button
                    class="seat"
                    :class="{
                      business: s.seat_class === 'BUSINESS',
                      selected: store.selectedIds.includes(s.id),
                      taken: s.status !== 'AVAILABLE',
                    }"
                    :disabled="s.status !== 'AVAILABLE'"
                    :title="`${s.label} · ${money(s.price)}`"
                    @click="pick(s)"
                  >{{ s.col }}</button>
                  <span
                    v-if="(s.seat_class === 'BUSINESS' && ['B', 'D'].includes(s.col)) || (s.seat_class !== 'BUSINESS' && s.col === 'C')"
                    class="aisle"
                  ></span>
                </template>
              </div>
            </div>
          </div>
        </Transition>
      </section>

      <aside class="card summary">
        <h2>Your seats</h2>
        <p v-if="!store.selectedSeats.length" class="muted">Pick up to {{ MAX_PASSENGERS }} seats from the cabin.</p>
        <div v-for="s in store.selectedSeats" :key="s.id" class="pax">
          <div class="pax-head">
            <strong>{{ s.label }}</strong>
            <small class="muted">{{ s.seat_class === 'BUSINESS' ? 'Business' : 'Economy' }}</small>
            <span>{{ money(s.price) }}</span>
          </div>
          <button type="button" class="btn ghost small seat-view-button" @click="showSeatView(s)">
            View this seat
          </button>
          <input v-model="store.names[s.id]" placeholder="Passenger full name (as on ID)" minlength="2" />
        </div>
        <div class="total"><span>Total</span><strong>{{ money(store.total) }}</strong></div>
        <p v-if="error" class="error">{{ error }}</p>
        <button class="btn" :disabled="!store.canHold || holding" @click="hold">
          {{ holding ? 'Holding seats…' : 'Hold seats & continue' }}
        </button>
        <small class="muted">Seats are held for 10 minutes while you pay.</small>
      </aside>
    </div>
  </template>
  <p v-else-if="error" class="error">{{ error }}</p>
</template>
