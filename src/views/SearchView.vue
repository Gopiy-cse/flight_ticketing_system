<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api/client'
import FlightCard from '../components/FlightCard.vue'
import type { Flight } from '../types'
import { AIRPORTS, cityOf, fmtDate, isoDate } from '../utils/format'

const router = useRouter()
const origin = ref('MAA')
const destination = ref('DEL')
const date = ref(isoDate(1))
const flights = ref<Flight[]>([])
const loading = ref(false)
const searched = ref(false)
const error = ref('')

function swap() {
  ;[origin.value, destination.value] = [destination.value, origin.value]
}

async function search() {
  error.value = ''
  if (origin.value === destination.value) {
    error.value = 'Origin and destination must be different.'
    return
  }
  loading.value = true
  try {
    flights.value = await api.searchFlights(origin.value, destination.value, date.value)
    searched.value = true
  } catch (e: any) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

const select = (id: number) => router.push({ name: 'seats', params: { id } })
</script>

<template>
  <section class="hero">
    <h1>Where to next?</h1>
    <p class="muted">Pick your exact seat in a 3D cabin and get a boarding pass you'll want to keep.</p>
  </section>

  <form class="card search" @submit.prevent="search">
    <label>From
      <select v-model="origin">
        <option v-for="a in AIRPORTS" :key="a.code" :value="a.code">{{ a.city }} ({{ a.code }})</option>
      </select>
    </label>
    <button type="button" class="btn ghost swap" title="Swap" @click="swap">⇄</button>
    <label>To
      <select v-model="destination">
        <option v-for="a in AIRPORTS" :key="a.code" :value="a.code">{{ a.city }} ({{ a.code }})</option>
      </select>
    </label>
    <label>Date
      <input v-model="date" type="date" :min="isoDate(0)" required />
    </label>
    <button class="btn" :disabled="loading">{{ loading ? 'Searching…' : 'Search flights' }}</button>
  </form>

  <p v-if="error" class="error">{{ error }}</p>

  <section v-if="searched" class="results">
    <h2>{{ cityOf(origin) }} → {{ cityOf(destination) }} <small class="muted">· {{ fmtDate(date) }}</small></h2>
    <p v-if="!flights.length" class="muted">No flights on this date. Demo data covers the next 14 days.</p>
    <FlightCard v-for="f in flights" :key="f.id" :flight="f" @select="select" />
  </section>
</template>
