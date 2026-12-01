import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '../api/client'
import type { Flight, Seat } from '../types'

export const MAX_PASSENGERS = 6

/**
 * Holds the in-progress booking. Phase 3's 3D cabin uses the exact same
 * store: it only needs to call toggle(seat) when a seat mesh is clicked.
 */
export const useBookingStore = defineStore('booking', () => {
  const flight = ref<Flight | null>(null)
  const seats = ref<Seat[]>([])
  const selectedIds = ref<number[]>([])
  const names = ref<Record<number, string>>({})
  const loading = ref(false)

  const selectedSeats = computed(() =>
    selectedIds.value.map((id) => seats.value.find((s) => s.id === id)).filter((s): s is Seat => !!s),
  )
  const total = computed(() => selectedSeats.value.reduce((sum, s) => sum + s.price, 0))
  const canHold = computed(
    () => selectedSeats.value.length > 0 && selectedSeats.value.every((s) => (names.value[s.id] ?? '').trim().length >= 2),
  )

  async function load(flightId: number) {
    loading.value = true
    try {
      const [f, s] = await Promise.all([api.getFlight(flightId), api.getSeats(flightId)])
      if (flight.value?.id !== f.id) {
        selectedIds.value = []
        names.value = {}
      }
      flight.value = f
      seats.value = s
      // drop selections that someone else took in the meantime
      selectedIds.value = selectedIds.value.filter((id) => s.find((x) => x.id === id)?.status === 'AVAILABLE')
    } finally {
      loading.value = false
    }
  }

  /** Returns false if the seat can't be selected (taken, or passenger limit reached). */
  function toggle(seat: Seat): boolean {
    if (seat.status !== 'AVAILABLE') return false
    const i = selectedIds.value.indexOf(seat.id)
    if (i >= 0) {
      selectedIds.value.splice(i, 1)
      return true
    }
    if (selectedIds.value.length >= MAX_PASSENGERS) return false
    selectedIds.value.push(seat.id)
    return true
  }

  function hold() {
    if (!flight.value) throw new Error('No flight selected')
    const passengers = selectedSeats.value.map((s) => ({ name: (names.value[s.id] ?? '').trim(), seat_id: s.id }))
    return api.createBooking(flight.value.id, passengers)
  }

  function reset() {
    selectedIds.value = []
    names.value = {}
  }

  return { flight, seats, selectedIds, names, loading, selectedSeats, total, canHold, load, toggle, hold, reset }
})
