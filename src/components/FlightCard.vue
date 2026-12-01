<script setup lang="ts">
import type { Flight } from '../types'
import { cityOf, duration, fmtTime, money } from '../utils/format'

defineProps<{ flight: Flight }>()
defineEmits<{ select: [id: number] }>()
</script>

<template>
  <article class="card flight">
    <div class="leg">
      <strong class="time">{{ fmtTime(flight.departure_time) }}</strong>
      <span>{{ flight.origin }}</span>
      <small class="muted">{{ cityOf(flight.origin) }}</small>
    </div>
    <div class="mid">
      <small class="muted">{{ duration(flight.departure_time, flight.arrival_time) }} · Non-stop</small>
      <div class="line"><span>✈</span></div>
      <small class="muted">{{ flight.flight_number }} · {{ flight.aircraft }}</small>
    </div>
    <div class="leg">
      <strong class="time">{{ fmtTime(flight.arrival_time) }}</strong>
      <span>{{ flight.destination }}</span>
      <small class="muted">{{ cityOf(flight.destination) }}</small>
    </div>
    <div class="buy">
      <small class="muted">from</small>
      <strong class="price">{{ money(flight.base_price) }}</strong>
      <button class="btn" @click="$emit('select', flight.id)">Select seats</button>
    </div>
  </article>
</template>
