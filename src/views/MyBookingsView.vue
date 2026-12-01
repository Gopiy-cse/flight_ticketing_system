<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '../api/client'
import type { Booking } from '../types'
import { cityOf, fmtDate, fmtTime, money } from '../utils/format'

const bookings = ref<Booking[]>([])
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    bookings.value = await api.myBookings()
  } catch (e: any) {
    error.value = e.message
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <h1>My bookings</h1>
  <p v-if="loading" class="muted">Loading…</p>
  <p v-if="error" class="error">{{ error }}</p>
  <p v-if="!loading && !bookings.length" class="muted">No bookings yet. <RouterLink to="/">Find a flight</RouterLink></p>
  <article v-for="b in bookings" :key="b.id" class="card booking">
    <div>
      <strong class="pnr">{{ b.pnr }}</strong>
      <span class="badge" :class="b.status.toLowerCase()">{{ b.status }}</span>
    </div>
    <div>
      {{ cityOf(b.flight.origin) }} → {{ cityOf(b.flight.destination) }} ·
      {{ fmtDate(b.flight.departure_time) }} {{ fmtTime(b.flight.departure_time) }}
    </div>
    <div class="muted">{{ b.tickets.map((t) => `${t.passenger_name} (${t.seat.label})`).join(', ') }}</div>
    <div class="row-end">
      <strong>{{ money(b.total_amount) }}</strong>
      <RouterLink v-if="b.status === 'PENDING'" class="btn small" :to="{ name: 'checkout', params: { id: b.id } }">Continue</RouterLink>
    </div>
  </article>
</template>
