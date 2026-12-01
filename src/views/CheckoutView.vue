<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api/client'
import type { Booking } from '../types'
import { cityOf, fmtDate, fmtTime, money } from '../utils/format'

const route = useRoute()
const booking = ref<Booking | null>(null)
const error = ref('')

onMounted(async () => {
  try {
    booking.value = await api.getBooking(Number(route.params.id))
  } catch (e: any) {
    error.value = e.message
  }
})
</script>

<template>
  <p v-if="error" class="error">{{ error }}</p>
  <section v-else-if="booking" class="card checkout">
    <h1>Seats held ✓</h1>
    <p class="muted">Booking reference <strong class="pnr">{{ booking.pnr }}</strong> · status {{ booking.status }}</p>
    <p>
      {{ cityOf(booking.flight.origin) }} → {{ cityOf(booking.flight.destination) }} ·
      {{ fmtDate(booking.flight.departure_time) }} {{ fmtTime(booking.flight.departure_time) }}
    </p>
    <ul class="ticket-list">
      <li v-for="t in booking.tickets" :key="t.ticket_no">
        <strong>{{ t.seat.label }}</strong> {{ t.passenger_name }} <span>{{ money(t.seat.price) }}</span>
      </li>
    </ul>
    <div class="total"><span>Total</span><strong>{{ money(booking.total_amount) }}</strong></div>
    <p class="muted">💳 Payment form, countdown timer and 3D boarding pass arrive in Phases 4–5.</p>
    <RouterLink class="btn ghost" to="/bookings">View my bookings</RouterLink>
  </section>
</template>
