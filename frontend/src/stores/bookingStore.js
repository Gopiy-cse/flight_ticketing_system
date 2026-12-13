import { defineStore } from 'pinia'
import { ref, reactive, computed } from 'vue'
import api from '../api'

const HOLD_KEY = 'skybook.holdId'
const LEGS = ['outbound', 'return']

export const useBookingStore = defineStore('booking', () => {
  const tripType   = ref('one_way')
  const passengers = ref(1)
  const returnDate = ref(null)
  const legs       = reactive({ outbound: { flight: null, seats: [] }, return: { flight: null, seats: [] } })
  const activeLeg  = ref('outbound')
  const hold       = ref(null) // { id, expiresAt (local ms), total, legs }
  const booking    = ref(null)
  const loading    = ref(false)
  const error      = ref(null)

  const isRoundTrip    = computed(() => tripType.value === 'round_trip')
  const tripLegs       = computed(() => (isRoundTrip.value ? LEGS : ['outbound']))
  const selectedSeats  = computed(() => legs[activeLeg.value].seats)
  const selectedFlight = computed({
    get: () => legs[activeLeg.value].flight,
    set: f => { legs[activeLeg.value].flight = f },
  })

  function startTrip({ type, pax, retDate }) {
    releaseHold()
    tripType.value   = type
    passengers.value = pax
    returnDate.value = retDate ?? null
    for (const l of LEGS) { legs[l].flight = null; legs[l].seats = [] }
    activeLeg.value = 'outbound'
    booking.value   = null
    error.value     = null
  }

  function setLeg(leg, flight) {
    activeLeg.value = leg
    if (legs[leg].flight?.id !== flight.id) { legs[leg].flight = flight; legs[leg].seats = [] }
  }

  function toggleSeat(seat) {
    const arr = legs[activeLeg.value].seats
    const idx = arr.findIndex(s => s.seat_number === seat.seat_number)
    if (idx >= 0) arr.splice(idx, 1)
    else arr.push(seat)
  }

  function isSeatSelected(seatNumber) {
    return legs[activeLeg.value].seats.some(s => s.seat_number === seatNumber)
  }

  function clearSeats() { legs[activeLeg.value].seats = [] }

  function applyHold(data) {
    // Count down against the server clock, not the local one
    const skew = new Date(data.server_time).getTime() - Date.now()
    hold.value = { id: data.hold_id, expiresAt: new Date(data.expires_at).getTime() - skew, total: data.total_price, legs: data.legs }
    sessionStorage.setItem(HOLD_KEY, data.hold_id)
  }

  function dropHold() {
    hold.value = null
    sessionStorage.removeItem(HOLD_KEY)
  }

  async function createHold() {
    error.value = null
    try {
      const { data } = await api.createHold({
        legs: tripLegs.value.map(l => ({
          flight_id:    legs[l].flight.id,
          seat_numbers: legs[l].seats.map(s => s.seat_number),
        })),
        replace_hold_id: hold.value?.id,
      })
      applyHold(data)
      return { ok: true }
    } catch (err) {
      error.value = err.response?.data?.detail ?? err.message
      return { ok: false, unavailable: err.response?.data?.unavailable ?? [] }
    }
  }

  // Resumes checkout after a page refresh, rebuilding the trip from the server-side hold.
  async function restoreHold() {
    const id = sessionStorage.getItem(HOLD_KEY)
    if (!id) return false
    try {
      const { data } = await api.getHold(id)
      if (data.status !== 'active') { dropHold(); return false }
      applyHold(data)
      tripType.value   = data.legs.length === 2 ? 'round_trip' : 'one_way'
      passengers.value = data.legs[0].seats.length
      for (const l of data.legs) { legs[l.leg].flight = l.flight; legs[l.leg].seats = l.seats }
      return true
    } catch {
      dropHold()
      return false
    }
  }

  async function releaseHold() {
    const id = hold.value?.id ?? sessionStorage.getItem(HOLD_KEY)
    dropHold()
    if (id) await api.releaseHold(id).catch(() => {})
  }

  // addons[i] = { outbound: { meal, bag }, return: { meal, bag } } for passenger i
  async function createBooking({ contact, passengerNames, addons = [], exitRowAck = false, payment }) {
    loading.value = true
    error.value   = null
    try {
      const { data } = await api.createBooking({
        hold_id:    hold.value.id,
        contact,
        passengers: passengerNames.map((name, i) => ({ name, addons: addons[i] })),
        exit_row_ack: exitRowAck,
        payment,
      })
      booking.value = data
      dropHold()
      return { ok: true, data }
    } catch (err) {
      error.value = err.response?.data?.detail ?? err.message
      return { ok: false, status: err.response?.status, errors: err.response?.data?.errors }
    } finally {
      loading.value = false
    }
  }

  async function fetchBooking(ref) {
    loading.value = true
    error.value   = null
    try {
      const { data } = await api.getBooking(ref)
      booking.value = data
    } catch (err) {
      error.value = err.response?.data?.detail ?? err.message
    } finally {
      loading.value = false
    }
  }

  function clear() {
    dropHold()
    for (const l of LEGS) { legs[l].flight = null; legs[l].seats = [] }
    activeLeg.value = 'outbound'
    booking.value   = null
    error.value     = null
  }

  return {
    tripType, passengers, returnDate, legs, activeLeg, hold, booking, loading, error,
    isRoundTrip, tripLegs, selectedSeats, selectedFlight,
    startTrip, setLeg, toggleSeat, isSeatSelected, clearSeats,
    createHold, restoreHold, releaseHold, dropHold, createBooking, fetchBooking, clear,
  }
})
