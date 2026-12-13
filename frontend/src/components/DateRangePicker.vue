<template>
  <div ref="rootEl" class="dates" :class="{ range: mode === 'range' }">
    <!-- Triggers (look like the other fields in the search row) -->
    <div class="fg">
      <label :for="`${uid}-depart`">{{ mode === 'range' ? 'Depart' : 'Date' }}</label>
      <button
        :id="`${uid}-depart`" ref="departBtn" type="button" class="trigger"
        :class="{ active: open && step === 'depart' }"
        aria-haspopup="dialog" :aria-expanded="open && step === 'depart'"
        @click="toggle('depart')"
      >
        <svg class="ico" viewBox="0 0 20 20" fill="currentColor" width="16" height="16" aria-hidden="true">
          <path fill-rule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clip-rule="evenodd" />
        </svg>
        <span>{{ fmtShort(date) }}</span>
      </button>
    </div>

    <div v-if="mode === 'range'" class="fg">
      <label :for="`${uid}-return`">Return</label>
      <button
        :id="`${uid}-return`" ref="returnBtn" type="button" class="trigger"
        :class="{ active: open && step === 'return' }"
        aria-haspopup="dialog" :aria-expanded="open && step === 'return'"
        @click="toggle('return')"
      >
        <svg class="ico" viewBox="0 0 20 20" fill="currentColor" width="16" height="16" aria-hidden="true">
          <path fill-rule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clip-rule="evenodd" />
        </svg>
        <span>{{ fmtShort(returnDate) }}</span>
      </button>
    </div>

    <!-- Calendar popover (teleported so it is never clipped by the card) -->
    <Teleport to="body">
      <div v-if="open && isMobile" class="dp-backdrop" @click="close"></div>

      <Transition name="dp">
        <div
          v-if="open" ref="popEl" class="dp-pop" :class="{ sheet: isMobile }" :style="popStyle"
          role="dialog" :aria-label="mode === 'range' ? 'Choose travel dates' : 'Choose departure date'"
        >
          <div v-if="isMobile" class="dp-grab" aria-hidden="true"></div>

          <!-- Depart / Return tabs -->
          <div v-if="mode === 'range'" class="dp-tabs">
            <button type="button" class="dp-tab" :class="{ on: step === 'depart' }" @click="goStep('depart')">
              <small>Depart</small><strong>{{ fmtShort(date) }}</strong>
            </button>
            <span class="dp-arrow" aria-hidden="true">→</span>
            <button type="button" class="dp-tab" :class="{ on: step === 'return' }" @click="goStep('return')">
              <small>Return</small><strong>{{ returnDate ? fmtShort(returnDate) : 'Select' }}</strong>
            </button>
          </div>

          <div class="dp-months" @mouseleave="hover = ''">
            <section v-for="(m, mi) in months" :key="m.key" class="dp-month">
              <header class="dp-mhead">
                <button v-if="mi === 0" type="button" class="dp-nav" :disabled="!canPrev" aria-label="Previous month" @click="shift(-1)">
                  <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16"><path fill-rule="evenodd" d="M12.7 5.3a1 1 0 010 1.4L9.4 10l3.3 3.3a1 1 0 11-1.4 1.4l-4-4a1 1 0 010-1.4l4-4a1 1 0 011.4 0z" clip-rule="evenodd"/></svg>
                </button>
                <span v-else class="dp-nav ghost"></span>

                <h3>{{ m.title }}</h3>

                <button v-if="mi === months.length - 1" type="button" class="dp-nav" :disabled="!canNext" aria-label="Next month" @click="shift(1)">
                  <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16"><path fill-rule="evenodd" d="M7.3 14.7a1 1 0 010-1.4L10.6 10 7.3 6.7a1 1 0 011.4-1.4l4 4a1 1 0 010 1.4l-4 4a1 1 0 01-1.4 0z" clip-rule="evenodd"/></svg>
                </button>
                <span v-else class="dp-nav ghost"></span>
              </header>

              <div class="dp-dow" aria-hidden="true">
                <span v-for="d in DOW" :key="d.k">{{ d.l }}</span>
              </div>

              <div class="dp-days" :class="{ fares: hasFares }">
                <template v-for="(c, i) in m.cells" :key="`${m.key}-${i}`">
                  <span v-if="!c" class="dp-day empty"></span>
                  <button
                    v-else type="button" class="dp-day" :class="dayClass(c)"
                    :disabled="isDisabled(c)" :aria-label="fmtLong(c)"
                    :aria-pressed="c === date || (mode === 'range' && c === returnDate)"
                    @click="pick(c)" @mouseenter="hover = c"
                  >
                    <span class="num">{{ Number(c.slice(8)) }}</span>
                    <small v-if="fares[c] != null" class="fare">{{ fareLabel(fares[c]) }}</small>
                  </button>
                </template>
              </div>
            </section>
          </div>

          <footer class="dp-foot">
            <div class="dp-chips">
              <button v-for="q in quick" :key="q.key" type="button" class="dp-chip" @click="applyQuick(q)">{{ q.label }}</button>
            </div>
            <p v-if="summary" class="dp-summary">{{ summary }}</p>
            <p v-else-if="mode === 'range'" class="dp-summary muted">
              {{ step === 'depart' ? 'Select your departure date' : 'Now select your return date' }}
            </p>
            <button v-if="isMobile" type="button" class="dp-done" @click="close">Done</button>
          </footer>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'

const props = defineProps({
  mode:       { type: String, default: 'single' },   // 'single' | 'range'
  date:       { type: String, default: '' },         // YYYY-MM-DD
  returnDate: { type: String, default: '' },         // YYYY-MM-DD (range mode)
  min:        { type: String, required: true },      // earliest selectable day
  maxDays:    { type: Number, default: 330 },        // how far ahead flights can be booked
  // Optional price calendar: { 'YYYY-MM-DD': 2499, ... }. Shown under each day, cheapest in green.
  fares:      { type: Object, default: () => ({}) },
})
const emit = defineEmits(['update:date', 'update:returnDate'])

/* ---------- helpers (all dates are local YYYY-MM-DD strings) ---------- */
const pad = n => String(n).padStart(2, '0')
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fromISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d) }
const fmtShort = iso => (iso ? fromISO(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : 'Select')
const fmtLong = iso => fromISO(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const fareLabel = n => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.0', '')}k` : String(n))

const uid = 'dp' + Math.random().toString(36).slice(2, 8)
const todayISO = toISO(new Date())
const DOW = [
  { k: 'su', l: 'S' }, { k: 'mo', l: 'M' }, { k: 'tu', l: 'T' }, { k: 'we', l: 'W' },
  { k: 'th', l: 'T' }, { k: 'fr', l: 'F' }, { k: 'sa', l: 'S' },
]
const GAP = 10 
const MARGIN = 8

/* ---------- state ---------- */
const open = ref(false)
const step = ref('depart')            // which date the next click will set
const hover = ref('')
const cursor = reactive({ y: 0, m: 0 }) // first visible month
const rootEl = ref(null)
const popEl = ref(null)
const departBtn = ref(null)
const returnBtn = ref(null)
const popStyle = ref({})
const vw = ref(typeof window !== 'undefined' ? window.innerWidth : 1024)

const isMobile = computed(() => vw.value <= 640)
const monthsShown = computed(() => (!isMobile.value && vw.value >= 700 ? 2 : 1))
const maxDate = computed(() => addDays(props.min, props.maxDays))
const hasFares = computed(() => Object.keys(props.fares).length > 0)
const cheapest = computed(() => {
  const v = Object.values(props.fares)
  return v.length ? Math.min(...v) : null
})

/* ---------- calendar grid ---------- */
function buildMonth(y, m) {
  const first = new Date(y, m, 1)
  const days = new Date(y, m + 1, 0).getDate()
  const cells = Array(first.getDay()).fill(null) // Sunday-first
  for (let d = 1; d <= days; d++) cells.push(toISO(new Date(y, m, d)))
  return {
    key: `${first.getFullYear()}-${first.getMonth()}`,
    title: first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    cells,
  }
}
const months = computed(() =>
  Array.from({ length: monthsShown.value }, (_, i) => {
    const d = new Date(cursor.y, cursor.m + i, 1)
    return buildMonth(d.getFullYear(), d.getMonth())
  }),
)

const monthIndex = iso => { const d = fromISO(iso); return d.getFullYear() * 12 + d.getMonth() }
const canPrev = computed(() => cursor.y * 12 + cursor.m > monthIndex(props.min))
const canNext = computed(() => cursor.y * 12 + cursor.m + monthsShown.value - 1 < monthIndex(maxDate.value))

function setCursor(iso) {
  const d = fromISO(iso < props.min ? props.min : iso)
  cursor.y = d.getFullYear()
  cursor.m = d.getMonth()
}
function shift(n) {
  const d = new Date(cursor.y, cursor.m + n, 1)
  cursor.y = d.getFullYear()
  cursor.m = d.getMonth()
}

/* ---------- selection ---------- */
const isDisabled = iso => iso < props.min || iso > maxDate.value

// while choosing the return date, preview the range up to the hovered day
const rangeEnd = computed(() =>
  step.value === 'return' && hover.value && hover.value > props.date ? hover.value : props.returnDate,
)

function dayClass(iso) {
  const range = props.mode === 'range'
  const start = props.date
  const end = rangeEnd.value
  const hasRange = range && !!end && end !== start
  const isStart = iso === start
  const isEnd = range && hasRange && iso === end
  return {
    today: iso === todayISO,
    start: isStart,
    end: isEnd,
    between: hasRange && iso > start && iso < end,
    'band-r': isStart && hasRange,
    'band-l': isEnd,
    cheap: cheapest.value != null && props.fares[iso] === cheapest.value,
  }
}

function pick(iso) {
  if (isDisabled(iso)) return
  if (props.mode === 'single') {
    emit('update:date', iso)
    return close()
  }
  if (step.value === 'depart') {
    emit('update:date', iso)
    if (!props.returnDate || props.returnDate < iso) emit('update:returnDate', iso)
    step.value = 'return'
    return
  }
  // picking the return date
  if (iso < props.date) {            // earlier than departure: start over from here
    emit('update:date', iso)
    emit('update:returnDate', iso)
    return
  }
  emit('update:returnDate', iso)
  close()
}

/* ---------- quick picks + summary ---------- */
const quick = computed(() => {
  const t = props.min
  const dow = fromISO(t).getDay()
  const sat = dow === 0 ? t : addDays(t, (6 - dow + 7) % 7)
  const sun = dow === 0 ? t : addDays(sat, 1)
  return [
    { key: 'today', label: 'Today', date: t },
    { key: 'tomorrow', label: 'Tomorrow', date: addDays(t, 1) },
    { key: 'weekend', label: 'This weekend', date: sat, ret: sun },
  ]
})

function applyQuick(q) {
  emit('update:date', q.date)
  if (props.mode === 'single') return close()
  if (q.ret) {
    emit('update:returnDate', q.ret)
    return close()
  }
  if (!props.returnDate || props.returnDate < q.date) emit('update:returnDate', q.date)
  step.value = 'return'
  setCursor(q.date)
}

const summary = computed(() => {
  if (props.mode !== 'range' || !props.returnDate) return ''
  if (props.returnDate === props.date) return 'Same-day return'
  const nights = Math.round((fromISO(props.returnDate) - fromISO(props.date)) / 86400000)
  return `${fmtShort(props.date)} → ${fmtShort(props.returnDate)} · ${nights} night${nights > 1 ? 's' : ''}`
})

/* ---------- open / close / position ---------- */
function openPicker(which) {
  vw.value = window.innerWidth
  step.value = which
  setCursor(which === 'return' && props.returnDate ? props.returnDate : props.date || props.min)
  open.value = true
  nextTick(place)
}
function toggle(which) {
  if (open.value && step.value === which) close()
  else openPicker(which)
}
function goStep(which) {
  step.value = which
  const iso = which === 'return' && props.returnDate ? props.returnDate : props.date
  if (iso) setCursor(iso)
}
function close() {
  open.value = false
  hover.value = ''
}

async function place() {
  if (!open.value) return
  if (isMobile.value) { popStyle.value = {}; return } // bottom sheet is positioned by CSS

  const r = rootEl.value.getBoundingClientRect()
  const width = Math.min(vw.value - 24, monthsShown.value === 2 ? 668 : 340)
  const left = Math.min(Math.max(12, r.left), vw.value - width - 12)

  // apply the width first so the height is measured at its final size
  popStyle.value = { ...popStyle.value, left: `${left}px`, width: `${width}px` }
  await nextTick()

  const h = popEl.value ? popEl.value.offsetHeight : 0
  if (!h) return requestAnimationFrame(place)   // not rendered yet, try again next frame

  const spaceAbove = r.top - GAP - MARGIN
  const spaceBelow = window.innerHeight - r.bottom - GAP - MARGIN

  let top
  if (h <= spaceAbove)      top = r.top - GAP - h          // fits above the field (preferred)
  else if (h <= spaceBelow) top = r.bottom + GAP           // otherwise below, if it fits there
  else                      top = Math.max(MARGIN, r.top - GAP - h) // otherwise pin near the top of the screen

  popStyle.value = {
    top: `${top}px`,
    left: `${left}px`,
    width: `${width}px`,
    maxHeight: `calc(100dvh - ${MARGIN * 2}px)`,  // never taller than the screen
    overflowY: 'auto',
  }
}

function onDocDown(e) {
  if (!open.value) return
  if (popEl.value?.contains(e.target) || rootEl.value?.contains(e.target)) return
  close()
}
function onKey(e) {
  if (open.value && e.key === 'Escape') {
    close()
    ;(step.value === 'return' && returnBtn.value ? returnBtn.value : departBtn.value)?.focus()
  }
}
function onResize() {
  vw.value = window.innerWidth
  nextTick(place)
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocDown)
  document.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
  window.addEventListener('scroll', place, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocDown)
  document.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('scroll', place, true)
})
</script>

<style scoped>
/* ---------- triggers ---------- */
.dates { display: flex; align-items: flex-end; gap: 10px; flex: 0 1 auto; position: relative; }
.fg { display: flex; flex-direction: column; gap: 6px; flex: 0 1 150px; min-width: 128px; }
.fg label { font-size: 0.72rem; font-weight: 600; color: var(--text-2); letter-spacing: 0.06em; text-transform: uppercase; }

.trigger {
  height: 44px; padding: 0 12px; display: flex; align-items: center; gap: 8px;
  background: rgba(255,255,255,0.06); border: 1px solid var(--border);
  border-radius: var(--radius-sm); color: var(--text-1);
  font: inherit; font-size: 0.95rem; text-align: left; cursor: pointer; transition: var(--t);
}
.trigger .ico { color: var(--text-2); flex-shrink: 0; }
.trigger span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.trigger:hover { background: var(--bg-card-hover); }
.trigger:focus-visible, .trigger.active {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px rgba(59,130,246,0.15);
  outline: none;
}
.trigger.active .ico { color: #60a5fa; }

/* ---------- popover ---------- */
.dp-pop {
  position: fixed; z-index: 1000;
  padding: 18px; border-radius: 20px;
  background: rgba(14,19,34,0.97); backdrop-filter: blur(20px);
  border: 1px solid var(--border, rgba(255,255,255,0.1));
  box-shadow: 0 24px 60px rgba(0,0,0,0.55);
  color: var(--text-1);
}
.dp-backdrop { position: fixed; inset: 0; z-index: 999; background: rgba(5,8,18,0.6); backdrop-filter: blur(2px); }

/* Depart / Return tabs */
.dp-tabs { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
.dp-arrow { color: var(--text-3); }
.dp-tab {
  flex: 1; display: flex; flex-direction: column; gap: 2px; text-align: left;
  padding: 8px 12px; border-radius: 12px; cursor: pointer; font: inherit; color: var(--text-1);
  background: rgba(255,255,255,0.04); border: 1px solid var(--border); transition: var(--t);
}
.dp-tab small { font-size: 0.68rem; color: var(--text-2); text-transform: uppercase; letter-spacing: 0.06em; }
.dp-tab strong { font-size: 0.95rem; }
.dp-tab.on { border-color: transparent; background: linear-gradient(rgba(14,19,34,0.9), rgba(14,19,34,0.9)) padding-box, linear-gradient(120deg, #3b82f6, #8b5cf6) border-box; border: 1px solid transparent; }

/* months */
.dp-months { display: flex; gap: 28px; }
.dp-month { flex: 1; min-width: 0; }
.dp-mhead { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.dp-mhead h3 { margin: 0; font-size: 0.98rem; font-weight: 700; }
.dp-nav {
  width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%;
  background: transparent; border: 1px solid transparent; color: var(--text-2); cursor: pointer; transition: var(--t);
}
.dp-nav:hover:not(:disabled) { background: rgba(255,255,255,0.08); color: var(--text-1); }
.dp-nav:disabled { opacity: 0.25; cursor: not-allowed; }
.dp-nav.ghost { visibility: hidden; }

.dp-dow { display: grid; grid-template-columns: repeat(7, 1fr); margin-bottom: 4px; }
.dp-dow span { text-align: center; font-size: 0.7rem; font-weight: 600; color: var(--text-3); padding: 4px 0; }

.dp-days { display: grid; grid-template-columns: repeat(7, 1fr); row-gap: 2px; }
.dp-day {
  position: relative; height: 40px; padding: 0; border: 0; background: transparent;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  color: var(--text-1); font: inherit; cursor: pointer;
}
.dp-day.empty { pointer-events: none; }
.dp-day .num {
  width: 34px; height: 34px; display: grid; place-items: center; border-radius: 50%;
  font-size: 0.9rem; font-weight: 600; transition: background 0.15s, transform 0.15s;
}
.dp-days.fares .dp-day { height: 52px; }
.dp-days.fares .dp-day .num { width: 30px; height: 30px; }
.fare { font-size: 0.6rem; color: var(--text-3); margin-top: 1px; line-height: 1; }
.dp-day.cheap .fare { color: #34d399; font-weight: 700; }

.dp-day:hover:not(:disabled):not(.start):not(.end) .num { background: rgba(255,255,255,0.12); }
.dp-day:active:not(:disabled) .num { transform: scale(0.92); }
.dp-day.today .num { box-shadow: inset 0 0 0 1.5px rgba(96,165,250,0.7); }
.dp-day:disabled { color: var(--text-3); opacity: 0.3; cursor: not-allowed; }

/* selected days use the same gradient as the headline */
.dp-day.start .num, .dp-day.end .num {
  background: linear-gradient(135deg, #3b82f6, #8b5cf6); color: #fff;
  box-shadow: 0 4px 14px rgba(99,102,241,0.45);
}
.dp-day.between { background: rgba(99,102,241,0.16); }
.dp-day.band-r { background: linear-gradient(90deg, transparent 50%, rgba(99,102,241,0.16) 50%); }
.dp-day.band-l { background: linear-gradient(270deg, transparent 50%, rgba(99,102,241,0.16) 50%); }
.dp-day.between:nth-child(7n+1) { border-radius: 17px 0 0 17px; }
.dp-day.between:nth-child(7n)   { border-radius: 0 17px 17px 0; }

/* footer */
.dp-foot { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border); display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; }
.dp-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.dp-chip {
  padding: 5px 12px; border-radius: 100px; cursor: pointer; font: inherit; font-size: 0.78rem;
  background: rgba(255,255,255,0.05); border: 1px solid var(--border); color: var(--text-2); transition: var(--t);
}
.dp-chip:hover { background: rgba(59,130,246,0.1); border-color: rgba(59,130,246,0.3); color: #60a5fa; }
.dp-summary { margin: 0 0 0 auto; font-size: 0.82rem; font-weight: 600; color: var(--text-1); }
.dp-summary.muted { color: var(--text-3); font-weight: 500; }
.dp-done {
  width: 100%; height: 44px; border: 0; border-radius: var(--radius-sm); cursor: pointer;
  background: var(--color-primary); color: #fff; font: inherit; font-weight: 600;
}

/* transitions */
.dp-enter-active, .dp-leave-active { transition: opacity 0.16s ease, transform 0.16s ease; }
.dp-enter-from, .dp-leave-to { opacity: 0; transform: translateY(-6px) scale(0.98); }

/* mobile: bottom sheet */
.dp-pop.sheet {
  top: 5px; left: 0; right: 0; bottom: 0; width: auto;
  max-height: 90dvh; overflow-y: auto;
  border-radius: 22px 22px 0 0;
  padding-bottom: calc(18px + env(safe-area-inset-bottom));
}
.dp-pop.sheet.dp-enter-from, .dp-pop.sheet.dp-leave-to { transform: translateY(100%); opacity: 1; }
.dp-grab { width: 40px; height: 4px; border-radius: 4px; background: rgba(255,255,255,0.2); margin: -6px auto 14px; }
.dp-pop.sheet .dp-summary { margin: 0; width: 100%; text-align: center; }
.dp-pop.sheet .dp-days.fares .dp-day { height: 54px; }

@media (max-width: 640px) {
  /* round-trip: Depart + Return span the whole row, like before */
  .dates.range { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; }
  .fg { min-width: 0; flex: 1 1 0; }
}
</style>