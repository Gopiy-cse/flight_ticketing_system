<template>
  <div class="seat-map" @mouseleave="onLeave">
    <!-- Business class -->
    <div class="class-block">
      <div class="class-header biz-header">
        <span class="class-label">Business Class</span>
        <span class="class-sub">Rows 1–5 · 2+2 layout</span>
      </div>

      <div class="col-labels biz-cols">
        <span class="row-num-ph"></span>
        <span>A</span><span>B</span>
        <span class="aisle-label">Aisle</span>
        <span>D</span><span>E</span>
      </div>

      <div v-for="row in 5" :key="'b'+row" class="seat-row">
        <span class="row-num">{{ row }}</span>
        <template v-for="col in ['A','B','_','D','E']" :key="col">
          <span v-if="col === '_'" class="aisle-gap"></span>
          <button v-else
            class="seat biz-seat"
            :class="seatClass(row, col, 'business')"
            :aria-disabled="isBooked(row, col)"
            @click="toggle(row, col)"
            @mouseenter="onEnter($event, row, col)"
            :title="canHover ? null : seatTitle(row, col)"
          >{{ row }}{{ col }}</button>
        </template>
      </div>
    </div>

    <!-- Economy class -->
    <div class="class-block eco-block">
      <div class="class-header eco-header">
        <span class="class-label">Economy Class</span>
        <span class="class-sub">Rows 6–30 · 3+3 layout</span>
      </div>

      <div class="col-labels eco-cols">
        <span class="row-num-ph"></span>
        <span>A</span><span>B</span><span>C</span>
        <span class="aisle-label">Aisle</span>
        <span>D</span><span>E</span><span>F</span>
      </div>

      <template v-for="row in ecoRows" :key="'e'+row">
        <div v-if="rowFeature(row, 'exit_row')" class="exit-bar" aria-hidden="true">
          <span>◂ Exit</span><span>Exit ▸</span>
        </div>
        <div class="seat-row" :class="{ wing: rowFeature(row, 'over_wing') }">
          <span class="row-num" :class="{ exit: rowFeature(row, 'exit_row') }">{{ row }}</span>
          <template v-for="col in ['A','B','C','_','D','E','F']" :key="col">
            <span v-if="col === '_'" class="aisle-gap"></span>
            <button v-else
              class="seat eco-seat"
              :class="[seatClass(row, col, 'economy'), { xl: rowFeature(row, 'extra_legroom') }]"
              :aria-disabled="isBooked(row, col)"
              @click="toggle(row, col)"
              @mouseenter="onEnter($event, row, col)"
              :title="canHover ? null : seatTitle(row, col)"
            >{{ row }}{{ col }}</button>
          </template>
        </div>
      </template>
    </div>

    <!-- Hover details: pointer devices only (touch shows a card in the page instead) -->
    <Teleport to="body">
      <SeatDetails
        v-if="tip"
        ref="tipEl"
        class="seat-tip"
        :style="tipStyle"
        :seat="tip.seat"
        :selected="isSelected(tip.seat.row, tip.seat.col)"
      />
    </Teleport>

    <!-- Legend -->
    <div class="map-legend">
      <span class="legend-item"><span class="legend-dot available-biz"></span>Biz available</span>
      <span class="legend-item"><span class="legend-dot available-eco"></span>Eco available</span>
      <span class="legend-item"><span class="legend-dot selected"></span>Selected</span>
      <span class="legend-item"><span class="legend-dot held"></span>On hold</span>
      <span class="legend-item"><span class="legend-dot booked"></span>Booked</span>
      <span class="legend-item"><span class="legend-dot available-eco xl"></span>Extra legroom</span>
      <span class="legend-item"><span class="legend-dot wing-dot"></span>Over the wing</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import SeatDetails from './SeatDetails.vue'

const props = defineProps({
  seats:         { type: Array,  default: () => [] },
  selectedSeats: { type: Array,  default: () => [] },
  maxPassengers: { type: Number, default: 1 },
})
// toggle: an available seat was clicked; pick: any seat was clicked; hover: any seat (or null on leave)
const emit = defineEmits(['toggle', 'pick', 'hover'])

const ecoRows = Array.from({ length: 25 }, (_, i) => i + 6)

const seatMap = computed(() => {
  const m = {}
  for (const s of props.seats) m[`${s.row}-${s.col}`] = s
  return m
})

function getSeat(row, col) {
  return seatMap.value[`${row}-${col}`]
}

// Row-wide features (exit row, wing, legroom) are the same for every seat in the row
function rowFeature(row, key) {
  return !!getSeat(row, 'A')?.features?.[key]
}

// ── Hover tooltip ──
const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches
const tip = ref(null)       // { seat, anchor: DOMRect }
const tipEl = ref(null)
const tipStyle = ref({})

function onEnter(e, row, col) {
  const seat = getSeat(row, col) || null
  emit('hover', seat)
  if (!canHover || !seat?.features) return
  if (!tip.value) tipStyle.value = { visibility: 'hidden' }
  tip.value = { seat, anchor: e.currentTarget.getBoundingClientRect() }
  nextTick(placeTip)
}

// Beside the seat, flipping to the left near the screen edge, and kept on screen vertically
function placeTip() {
  const el = tipEl.value?.$el
  if (!tip.value || !el) return
  const a = tip.value.anchor, w = el.offsetWidth, h = el.offsetHeight
  const left = a.right + 12 + w <= window.innerWidth - 8 ? a.right + 12 : Math.max(8, a.left - 12 - w)
  const top = Math.min(Math.max(68, a.top + a.height / 2 - h / 2), window.innerHeight - h - 8)
  tipStyle.value = { left: `${left}px`, top: `${top}px` }
}

function hideTip() { tip.value = null }
function onLeave() {
  emit('hover', null)
  hideTip()
}
onMounted(() => window.addEventListener('scroll', hideTip, true))
onBeforeUnmount(() => window.removeEventListener('scroll', hideTip, true))

function isBooked(row, col) {
  const s = getSeat(row, col)
  return !s || s.status !== 'available'
}

function isSelected(row, col) {
  return props.selectedSeats.some(s => s.row === row && s.col === col)
}

function seatClass(row, col, cls) {
  if (isSelected(row, col))  return 'selected'
  const s = getSeat(row, col)
  if (s?.status === 'held') return 'held'
  if (!s || s.status !== 'available') return 'booked'
  return cls === 'business' ? 'avail-biz' : 'avail-eco'
}

function seatTitle(row, col) {
  if (isSelected(row, col)) return `${row}${col} · selected — click again to remove`
  const s = getSeat(row, col)
  if (s?.status === 'held') return `${row}${col} · on hold`
  if (!s || s.status !== 'available') return `${row}${col} · booked`
  return s.price ? `${row}${col} · ₹${Number(s.price).toLocaleString('en-IN')}` : `${row}${col}`
}

function toggle(row, col) {
  const seat = getSeat(row, col)
  if (!seat) return
  emit('pick', seat)
  if (seat.status === 'available') emit('toggle', seat)
}
</script>

<style scoped>
.seat-map {
  display: flex; flex-direction: column; gap: 0;
  --seat-w: 28px; --seat-h: 24px; --biz-w: calc(var(--seat-w) * 1.2); --aisle-w: 30px; --gap: 3px;
}

.class-block { padding: 16px 16px 0; }
.eco-block   { padding-top: 12px; }

.class-header {
  display: flex; align-items: baseline; gap: 10px; margin-bottom: 10px;
}
.class-label { font-size: 0.8rem; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; }
.class-sub   { font-size: 0.7rem; color: var(--text-3); }
.biz-header .class-label { color: #fbbf24; }
.eco-header .class-label { color: #60a5fa; }

/* Column labels */
.col-labels {
  display: grid; align-items: center; justify-content: center; gap: var(--gap); margin-bottom: 5px;
  font-size: 0.65rem; font-weight: 700; color: var(--text-3); text-transform: uppercase; text-align: center;
}
.aisle-label { font-size: 0.55rem; }
.row-num-ph  { width: 20px; }

/* Seat row */
.seat-row {
  display: grid; align-items: center; justify-content: center; gap: var(--gap); padding-bottom: var(--gap);
}
/* Wing tips at the panel edges beside the rows over the wing */
.seat-row.wing {
  background: linear-gradient(90deg,
    rgba(148,163,184,0.16) 0 10px, transparent 10px calc(100% - 10px), rgba(148,163,184,0.16) calc(100% - 10px));
}
.exit-bar {
  display: flex; justify-content: space-between;
  width: calc(20px + 6 * var(--seat-w) + var(--aisle-w) + 7 * var(--gap)); max-width: 100%;
  margin: 2px auto 3px; padding-left: 20px;
  font-size: 0.55rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #f87171;
}
.row-num.exit { color: #f87171; font-weight: 700; }
.biz-cols, .class-block:first-child .seat-row {
  grid-template-columns: 20px repeat(2, var(--biz-w)) var(--aisle-w) repeat(2, var(--biz-w));
}
.eco-cols, .class-block:not(:first-child) .seat-row {
  grid-template-columns: 20px repeat(3, var(--seat-w)) var(--aisle-w) repeat(3, var(--seat-w));
}

.row-num { font-size: 0.65rem; color: var(--text-3); text-align: right; padding-right: 4px; }

/* Seats */
.seat {
  width: 100%; height: var(--seat-h); border-radius: 4px 4px 3px 3px;
  font-size: 0.6rem; font-weight: 600; cursor: pointer;
  border: 1px solid transparent; transition: all 0.12s ease;
  display: flex; align-items: center; justify-content: center;
  overflow: hidden;
}
/* Touch screens keep :hover after a tap, so these previews are for real pointers only */
@media (hover: hover) {
  .seat:hover:not([aria-disabled="true"]):not(.selected) { transform: translateY(-1px); filter: brightness(1.2); }
}
.seat[aria-disabled="true"] { cursor: not-allowed; }

/* Status colors */
.avail-biz  { background: rgba(245,158,11,0.18); border-color: rgba(245,158,11,0.4); color: #fbbf24; }
.avail-eco  { background: rgba(59,130,246,0.15); border-color: rgba(59,130,246,0.35); color: #60a5fa; }
.selected   { background: rgba(16,185,129,0.25); border-color: #10b981; color: #34d399; box-shadow: 0 0 6px rgba(16,185,129,0.4); }
/* Hovering a selected seat previews its removal */
@media (hover: hover) {
  .seat.selected:hover { background: rgba(248,113,113,0.18); border-color: #f87171; color: #fca5a5; box-shadow: none; }
}
.booked     { background: rgba(255,255,255,0.03); border-color: rgba(255,255,255,0.06); color: var(--text-3); }
.held {
  background: repeating-linear-gradient(135deg, rgba(251,191,36,0.14) 0 3px, rgba(251,191,36,0.04) 3px 6px);
  border-color: rgba(251,191,36,0.3); color: rgba(251,191,36,0.6);
}
/* Extra-legroom seats get a violet top edge */
.xl { box-shadow: inset 0 3px 0 rgba(167,139,250,0.9); }
.xl.booked, .xl.held { box-shadow: inset 0 3px 0 rgba(167,139,250,0.3); }

.seat-tip { position: fixed; z-index: 200; width: 280px; pointer-events: none; }

/* Legend */
.map-legend {
  display: flex; flex-wrap: wrap; gap: 12px 20px;
  padding: 14px 16px; border-top: 1px solid var(--border); margin-top: 10px;
}
.legend-item { display: flex; align-items: center; gap: 6px; font-size: 0.72rem; color: var(--text-2); }
.legend-dot  { width: 12px; height: 10px; border-radius: 2px; border: 1px solid transparent; }
.available-biz { background: rgba(245,158,11,0.18); border-color: rgba(245,158,11,0.4); }
.available-eco { background: rgba(59,130,246,0.15); border-color: rgba(59,130,246,0.35); }
.selected      { background: rgba(16,185,129,0.25); border-color: #10b981; }
.booked        { background: rgba(255,255,255,0.03); border-color: rgba(255,255,255,0.06); }
.legend-dot.xl { box-shadow: inset 0 2px 0 rgba(167,139,250,0.9); }
.wing-dot      { background: rgba(148,163,184,0.3); }

/* Touch screens: grow the seats into finger-sized targets.
   Tablets share the row with the 280px selection panel; phones give the map the full width. */
@media (max-width: 1024px) {
  .seat-map { --seat-w: clamp(28px, calc((100vw - 400px) / 6), 40px); --seat-h: 30px; }
  .seat { font-size: 0.66rem; }
}
@media (max-width: 700px) {
  .seat-map { --seat-w: clamp(28px, calc((100vw - 120px) / 6), 42px); --seat-h: 32px; }
  .seat-map { --gap: 4px; }
  .seat { font-size: 0.68rem; }
}
</style>
