<script setup lang="ts">
import { computed } from 'vue'
import { BackSide, DoubleSide } from 'three'
import SeatMesh from './SeatMesh.vue'
import type { Seat } from '../types'
import { CABIN_RADIUS, rowZ, seatX } from '../utils/cabin'

const props = defineProps<{ seats: Seat[]; selectedIds: number[]; hoverId: number | null }>()
defineEmits<{ select: [seat: Seat]; hover: [seat: Seat]; leave: [seat: Seat] }>()

const R = CABIN_RADIUS
const WALL_ANGLE = (25 * Math.PI) / 180

const lastRow = computed(() => props.seats.reduce((m, s) => Math.max(m, s.row), 1))
const length = computed(() => rowZ(lastRow.value) + 3.5)
const centerZ = computed(() => rowZ(lastRow.value) / 2)
const rowNumbers = computed(() => Array.from({ length: lastRow.value }, (_, i) => i + 1))
const selectedSet = computed(() => new Set(props.selectedIds))

const items = computed(() =>
  props.seats.map((seat) => ({
    seat,
    x: seatX(seat.col, seat.seat_class),
    z: rowZ(seat.row),
    state: selectedSet.value.has(seat.id) ? 'selected' : seat.status !== 'AVAILABLE' ? 'taken' : 'available',
  })) as { seat: Seat; x: number; z: number; state: 'available' | 'selected' | 'taken' }[],
)
</script>

<template>
  <TresFog :args="['#122235', 22, 64]" />
  <TresAmbientLight :intensity="1.05" />
  <TresHemisphereLight :args="['#ffe7c2', '#1b2939', 1.15]" />
  <TresDirectionalLight :position="[4, 8, 5]" :intensity="1.8" />

  <!-- floor + aisle carpet -->
  <TresMesh :rotation="[-Math.PI / 2, 0, 0]" :position="[0, 0, centerZ]">
    <TresPlaneGeometry :args="[R * 2, length]" />
    <TresMeshStandardMaterial color="#4d4a47" :roughness="0.92" />
  </TresMesh>
  <TresMesh :rotation="[-Math.PI / 2, 0, 0]" :position="[0, 0.005, centerZ]">
    <TresPlaneGeometry :args="[0.76, length]" />
    <TresMeshStandardMaterial color="#15283a" :roughness="0.96" />
  </TresMesh>
  <template v-for="side in [-1, 1]" :key="`aisle-${side}`">
    <TresMesh :rotation="[-Math.PI / 2, 0, 0]" :position="[side * 0.34, 0.009, centerZ]">
      <TresPlaneGeometry :args="[0.025, length]" />
      <TresMeshBasicMaterial color="#c99a58" />
    </TresMesh>
  </template>

  <!-- fuselage shell: open-top half cylinder, rendered inside-out for a cutaway look -->
  <TresMesh :rotation="[Math.PI / 2, 0, 0]" :position="[0, 0, centerZ]">
    <TresCylinderGeometry :args="[R, R, length, 48, 1, true, Math.PI / 2, Math.PI]" />
    <TresMeshStandardMaterial color="#344659" :side="BackSide" :roughness="0.88" />
  </TresMesh>

  <!-- front and rear bulkheads -->
  <TresMesh :position="[0, 0, -1.2]">
    <TresCircleGeometry :args="[R, 48, 0, Math.PI]" />
    <TresMeshStandardMaterial color="#2a3c4d" :side="DoubleSide" />
  </TresMesh>
  <TresMesh :position="[0, 0, rowZ(lastRow) + 2.3]">
    <TresCircleGeometry :args="[R, 48, 0, Math.PI]" />
    <TresMeshStandardMaterial color="#2a3c4d" :side="DoubleSide" />
  </TresMesh>

  <!-- overhead bins and cabin lighting -->
  <template v-for="side in [-1, 1]" :key="`cabin-${side}`">
    <TresMesh
      :position="[side * 1.48, 1.63, centerZ]"
      :rotation="[Math.PI / 2, 0, 0]"
    >
      <TresCylinderGeometry :args="[0.27, 0.27, length - 0.8, 32]" />
      <TresMeshStandardMaterial color="#657586" :roughness="0.85" />
    </TresMesh>
    <TresMesh :position="[side * 0.92, 2.04, centerZ]">
      <TresBoxGeometry :args="[0.06, 0.04, length - 1]" />
      <TresMeshBasicMaterial color="#ffd89a" />
    </TresMesh>
  </template>

  <!-- windows, one pair per row -->
  <template v-for="r in rowNumbers" :key="r">
    <template v-for="side in [-1, 1]" :key="`window-${r}-${side}`">
      <TresMesh :position="[side * R * 0.9, 1, rowZ(r)]" :rotation="[0, 0, side * WALL_ANGLE]">
        <TresBoxGeometry :args="[0.08, 0.4, 0.45]" />
        <TresMeshStandardMaterial color="#788797" :roughness="0.6" />
      </TresMesh>
      <TresMesh :position="[side * 2, 1, rowZ(r)]" :rotation="[0, 0, side * WALL_ANGLE]">
        <TresBoxGeometry :args="[0.04, 0.3, 0.34]" />
        <TresMeshBasicMaterial color="#5aa9ca" />
      </TresMesh>
      <TresMesh :position="[side * 1.93, 1.01, rowZ(r) + 0.035]" :scale="[0.016, 0.045, 0.14]">
        <TresSphereGeometry :args="[1, 14, 10]" />
        <TresMeshBasicMaterial color="#f4f3ea" :transparent="true" :opacity="0.78" />
      </TresMesh>
      <TresMesh :position="[side * 1.93, 0.96, rowZ(r) - 0.075]" :scale="[0.014, 0.028, 0.07]">
        <TresSphereGeometry :args="[1, 14, 10]" />
        <TresMeshBasicMaterial color="#fffaf0" :transparent="true" :opacity="0.7" />
      </TresMesh>
    </template>
  </template>

  <!-- seats -->
  <SeatMesh
    v-for="it in items"
    :key="it.seat.id"
    :seat="it.seat"
    :x="it.x"
    :z="it.z"
    :state="it.state"
    :hovered="hoverId === it.seat.id"
    @select="$emit('select', $event)"
    @hover="$emit('hover', $event)"
    @leave="$emit('leave', $event)"
  />
</template>
