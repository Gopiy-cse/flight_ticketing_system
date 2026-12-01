<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { TresCanvas } from '@tresjs/core'
import { OrbitControls } from '@tresjs/cientos'
import CabinScene from './CabinScene.vue'
import type { Seat } from '../types'
import { CABIN_RADIUS, rowZ, seatX } from '../utils/cabin'
import { money } from '../utils/format'

type Vector3Tuple = [number, number, number]
type CameraPose = { position: Vector3Tuple; target: Vector3Tuple }

const props = defineProps<{ seats: Seat[]; selectedIds: number[]; seatView: Seat | null }>()
const emit = defineEmits<{ select: [seat: Seat]; exitSeatView: [] }>()

const MAX_POLAR = Math.PI / 2.05 // keep the camera above the floor

const lastRow = computed(() => props.seats.reduce((m, s) => Math.max(m, s.row), 1))
const firstEconomyRow = computed(() => props.seats.find((s) => s.seat_class === 'ECONOMY')?.row ?? 1)

// ---- hover ----
const hovered = ref<Seat | null>(null)
const onHover = (seat: Seat) => (hovered.value = seat)
const onLeave = (seat: Seat) => {
  if (hovered.value?.id === seat.id) hovered.value = null
}
const hoverText = computed(() => {
  const s = hovered.value
  if (!s) return ''
  const cls = s.seat_class === 'BUSINESS' ? 'Business' : 'Economy'
  const state = s.status === 'AVAILABLE' ? money(s.price) : 'Taken'
  return `Seat ${s.label} · ${cls} · ${state}`
})

// ---- camera focus (smoothly slides along the cabin) ----
const focusRowNo = ref(3)
const focusZ = ref(rowZ(3))
let goal = focusZ.value
let raf = 0
let cameraRaf = 0
const cameraPose = ref<CameraPose | null>(null)

function step() {
  const d = goal - focusZ.value
  if (Math.abs(d) < 0.01) {
    focusZ.value = goal
    raf = 0
    return
  }
  focusZ.value += d * 0.12
  raf = requestAnimationFrame(step)
}
function focusRow(row: number) {
  focusRowNo.value = row
  goal = rowZ(row)
  if (!raf) raf = requestAnimationFrame(step)
}
const onSlide = (e: Event) => focusRow(Number((e.target as HTMLInputElement).value))

const defaultCameraPosition = computed<Vector3Tuple>(() => [3.6, 3.4, focusZ.value + 5.8])
const defaultCameraTarget = computed<Vector3Tuple>(() => [0, 0.65, focusZ.value])
const camPos = computed(() => cameraPose.value?.position ?? defaultCameraPosition.value)
const camTarget = computed(() => cameraPose.value?.target ?? defaultCameraTarget.value)
const seatViewLabel = computed(() => {
  const seat = props.seatView
  if (!seat) return ''
  const view = seat.col === 'A' || seat.col === 'F' ? ' · window view' : ''
  return `Seat ${seat.label}${view}`
})
const cursor = computed(() => (props.seatView ? 'grab' : hovered.value?.status === 'AVAILABLE' ? 'pointer' : 'grab'))

function animateCamera(
  position: Vector3Tuple,
  target: Vector3Tuple,
  holdAtDestination: boolean,
  fromPose?: CameraPose,
) {
  if (cameraRaf) cancelAnimationFrame(cameraRaf)
  const fromPosition: Vector3Tuple = fromPose ? [...fromPose.position] : [...camPos.value]
  const fromTarget: Vector3Tuple = fromPose ? [...fromPose.target] : [...camTarget.value]
  const started = performance.now()
  const duration = 850

  function stepCamera(now: number) {
    const progress = Math.min((now - started) / duration, 1)
    const eased = progress * progress * (3 - 2 * progress)
    const interpolate = (from: Vector3Tuple, to: Vector3Tuple): Vector3Tuple => [
      from[0] + (to[0] - from[0]) * eased,
      from[1] + (to[1] - from[1]) * eased,
      from[2] + (to[2] - from[2]) * eased,
    ]

    cameraPose.value = {
      position: interpolate(fromPosition, position),
      target: interpolate(fromTarget, target),
    }

    if (progress < 1) {
      cameraRaf = requestAnimationFrame(stepCamera)
    } else {
      cameraPose.value = holdAtDestination ? { position, target } : null
      cameraRaf = 0
    }
  }

  cameraRaf = requestAnimationFrame(stepCamera)
}

watch(
  () => props.seatView,
  (seat) => {
    if (seat) {
      const currentPose: CameraPose = {
        position: [...camPos.value],
        target: [...camTarget.value],
      }
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      focusRowNo.value = seat.row
      focusZ.value = rowZ(seat.row)
      goal = focusZ.value

      const x = seatX(seat.col, seat.seat_class)
      const z = rowZ(seat.row)
      const isWindowSeat = seat.col === 'A' || seat.col === 'F'
      const position: Vector3Tuple = [x, 1.14, z + 0.08]
      const target: Vector3Tuple = isWindowSeat
        ? [(seat.col === 'A' ? -1 : 1) * (CABIN_RADIUS * 0.96), 1.18, z - 0.32]
        : [x, 1.35, z - 2.2]

      animateCamera(position, target, true, currentPose)
    } else if (cameraPose.value) {
      animateCamera(defaultCameraPosition.value, defaultCameraTarget.value, false)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cancelAnimationFrame(cameraRaf)
})
</script>

<template>
  <div class="cabin-3d cabin-interior" :style="{ cursor }">
    <TresCanvas clear-color="#122235">
      <TresPerspectiveCamera :position="camPos" :fov="50" :near="0.1" :far="80" />
      <OrbitControls
        make-default
        enable-damping
        :target="camTarget"
        :min-distance="2.5"
        :max-distance="17"
        :max-polar-angle="MAX_POLAR"
      />
      <CabinScene
        :seats="seats"
        :selected-ids="selectedIds"
        :hover-id="hovered?.id ?? null"
        @select="emit('select', $event)"
        @hover="onHover"
        @leave="onLeave"
      />
    </TresCanvas>

    <div class="hud hud-top">
      <template v-if="seatView">
        <span class="chip">{{ seatViewLabel }}</span>
        <button type="button" class="btn ghost small" @click="emit('exitSeatView')">Return to cabin</button>
      </template>
      <template v-else>
        <span v-if="hoverText" class="chip">{{ hoverText }}</span>
        <span v-else class="chip muted">Drag to rotate · scroll to zoom · tap a seat</span>
      </template>
    </div>

    <div v-if="!seatView" class="hud hud-bottom">
      <button type="button" class="btn ghost small" @click="focusRow(1)">Business</button>
      <button type="button" class="btn ghost small" @click="focusRow(firstEconomyRow)">Economy</button>
      <input type="range" min="1" :max="lastRow" :value="focusRowNo" aria-label="Jump to row" @input="onSlide" />
      <span class="chip">Row {{ focusRowNo }}</span>
    </div>
  </div>
</template>
