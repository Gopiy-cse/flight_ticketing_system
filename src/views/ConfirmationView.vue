<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api/client'
import BookingSummary from '../components/BookingSummary.vue'
import type { Booking } from '../types'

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

  <template v-else-if="booking">
    <section v-if="booking.status !== 'CONFIRMED'" class="card">
      <h2>This booking isn't confirmed yet</h2>
      <p class="muted">Status: {{ booking.status }}</p>
      <RouterLink v-if="booking.status === 'PENDING'" class="btn" :to="{ name: 'checkout', params: { id: booking.id } }">
        Go to payment
      </RouterLink>
    </section>

    <template v-else>
      <section class="card success">
        <div class="check">✓</div>
        <h1>You're booked!</h1>
        <p class="muted">Booking reference</p>
        <p class="pnr pnr-big">{{ booking.pnr }}</p>
        <p class="muted">{{ booking.tickets.length }} {{ booking.tickets.length === 1 ? 'ticket' : 'tickets' }} confirmed. Keep this reference for check-in.</p>
      </section>

      <section class="card">
        <BookingSummary :booking="booking" />
        <ul class="ticket-nos">
          <li v-for="t in booking.tickets" :key="t.ticket_no">
            <span>{{ t.passenger_name }} · {{ t.seat.label }}</span>
            <code>{{ t.ticket_no }}</code>
          </li>
        </ul>
        <p class="muted">🎫 Your 3D boarding pass, PDF ticket and email copy arrive in Phase 5.</p>
        <div class="actions">
          <RouterLink class="btn" to="/bookings">My bookings</RouterLink>
          <RouterLink class="btn ghost" to="/">Book another flight</RouterLink>
        </div>
      </section>
    </template>
  </template>
</template>
