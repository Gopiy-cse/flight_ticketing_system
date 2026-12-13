<template>
  <div class="seat-details" :class="{ compact }">
    <div class="sd-head">
      <span class="sd-num" :class="seat.seat_class">{{ seat.seat_number }}</span>
      <div class="sd-title">
        <strong>{{ seat.seat_class === 'business' ? 'Business' : 'Economy' }} · {{ cap(f.position) }}</strong>
        <span>Row {{ seat.row }}<template v-if="f.exit_row"> · Exit row</template><template v-else-if="f.bulkhead"> · Bulkhead</template></span>
      </div>
      <div class="sd-price">
        <span v-if="status" class="sd-status" :class="status">{{ STATUS_LABEL[status] }}</span>
        <template v-else>
          <strong>{{ formatPrice(seat.price) }}</strong>
          <span v-if="seat.seat_fee">incl. {{ formatPrice(seat.seat_fee) }} seat</span>
        </template>
      </div>
      <button v-if="closable" class="sd-close" aria-label="Close seat details" @click="$emit('close')">×</button>
    </div>

    <div v-if="tags.length" class="sd-tags">
      <span v-for="t in tags" :key="t.key" class="sd-tag" :class="t.key">{{ t.label }}</span>
    </div>

    <dl class="sd-facts">
      <div><dt>Legroom</dt><dd>{{ f.legroom_in }}″ <small>{{ f.legroom_label.toLowerCase() }}</small></dd></div>
      <div><dt>Recline</dt><dd>{{ f.recline_in ? `${f.recline_in}″` : 'None' }} <small v-if="f.recline_in">{{ f.recline_label.toLowerCase() }}</small></dd></div>
      <div><dt>Toilets</dt><dd>{{ toiletText }}</dd></div>
    </dl>

    <ul v-if="!compact && seat.extras?.length && !status" class="sd-extras">
      <li><span>Base fare</span><span>{{ formatPrice(seat.base_price) }}</span></li>
      <li v-for="e in seat.extras" :key="e.code"><span>{{ e.label }}</span><span>+{{ formatPrice(e.amount) }}</span></li>
    </ul>

    <p v-for="n in f.notes" :key="n" class="sd-note">{{ n }}</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  seat:     { type: Object,  required: true },
  selected: { type: Boolean, default: false },
  compact:  { type: Boolean, default: false },
  closable: { type: Boolean, default: false },
})
defineEmits(['close'])

const STATUS_LABEL = { selected: 'Selected', held: 'On hold', booked: 'Booked' }

const f = computed(() => props.seat.features)
const status = computed(() => {
  if (props.selected) return 'selected'
  if (props.seat.status === 'held') return 'held'
  return props.seat.status === 'available' ? null : 'booked'
})
const tags = computed(() => [
  f.value.extra_legroom && { key: 'legroom', label: 'Extra legroom' },
  f.value.exit_row      && { key: 'exit',    label: 'Exit row' },
  f.value.front         && { key: 'front',   label: 'Front of cabin' },
  f.value.over_wing     && { key: 'wing',    label: 'Over the wing' },
  f.value.quiet_zone    && { key: 'quiet',   label: 'Quiet zone' },
  f.value.near_toilets  && { key: 'busy',    label: 'Near toilets' },
].filter(Boolean))
const toiletText = computed(() => {
  const t = f.value.toilet
  return `${t.where === 'front' ? 'Front' : 'Rear'} · ${t.rows} row${t.rows > 1 ? 's' : ''} ${t.where === 'front' ? 'ahead' : 'back'} (~${t.metres} m)`
})

const cap = s => s.charAt(0).toUpperCase() + s.slice(1)
const formatPrice = n => '₹' + Number(n).toLocaleString('en-IN')
</script>

<style scoped>
.seat-details {
  display: flex; flex-direction: column; gap: 10px;
  padding: 12px 14px; border-radius: 12px;
  background: rgba(10,16,32,0.97); border: 1px solid rgba(255,255,255,0.1);
  box-shadow: 0 16px 40px rgba(0,0,0,0.5);
  color: var(--text-2); font-size: 0.75rem; text-align: left;
}

.sd-head { display: flex; align-items: center; gap: 10px; }
.sd-num {
  font-size: 0.95rem; font-weight: 800; min-width: 42px; text-align: center;
  padding: 4px 6px; border-radius: 6px; flex-shrink: 0;
}
.sd-num.business { background: rgba(245,158,11,0.15); color: #fbbf24; }
.sd-num.economy  { background: rgba(59,130,246,0.12); color: #60a5fa; }
.sd-title { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.sd-title strong { color: var(--text-1); font-size: 0.8rem; }
.sd-title span { color: var(--text-3); font-size: 0.7rem; }
.sd-price { display: flex; flex-direction: column; align-items: flex-end; gap: 1px; white-space: nowrap; }
.sd-price strong { color: var(--color-primary); font-size: 0.9rem; }
.sd-price span { color: var(--text-3); font-size: 0.66rem; }
.sd-status { padding: 2px 8px; border-radius: 100px; font-size: 0.68rem !important; font-weight: 700; }
.sd-status.selected { background: rgba(16,185,129,0.15); color: #34d399 !important; }
.sd-status.held     { background: rgba(251,191,36,0.12); color: #fbbf24 !important; }
.sd-status.booked   { background: rgba(255,255,255,0.06); color: var(--text-2) !important; }
.sd-close {
  width: 24px; height: 24px; border-radius: 50%; flex-shrink: 0;
  border: 1px solid var(--border); background: transparent; color: var(--text-2);
  font-size: 1rem; line-height: 1; cursor: pointer;
}

.sd-tags { display: flex; flex-wrap: wrap; gap: 5px; }
.sd-tag {
  padding: 2px 8px; border-radius: 100px; font-size: 0.66rem; font-weight: 700;
  background: rgba(255,255,255,0.05); color: var(--text-2);
}
.sd-tag.legroom { background: rgba(167,139,250,0.15); color: #c4b5fd; }
.sd-tag.exit    { background: rgba(248,113,113,0.12); color: #fca5a5; }
.sd-tag.front   { background: rgba(59,130,246,0.12);  color: #93c5fd; }
.sd-tag.quiet   { background: rgba(16,185,129,0.12);  color: #6ee7b7; }
.sd-tag.busy    { background: rgba(251,191,36,0.1);   color: #fcd34d; }

.sd-facts { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; }
.sd-facts > div { display: contents; }
.sd-facts dt { color: var(--text-3); }
.sd-facts dd { margin: 0; color: var(--text-1); font-weight: 600; }
.sd-facts small { color: var(--text-3); font-weight: 400; }

.sd-extras {
  list-style: none; margin: 0; padding: 8px 0 0; border-top: 1px solid var(--border);
  display: flex; flex-direction: column; gap: 3px;
}
.sd-extras li { display: flex; justify-content: space-between; gap: 12px; }
.sd-note { margin: 0; color: var(--text-3); font-size: 0.7rem; line-height: 1.4; }

.compact { gap: 8px; padding: 10px 12px; box-shadow: none; }
.compact .sd-facts { grid-template-columns: repeat(3, auto); gap: 2px 10px; }
.compact .sd-facts > div { display: flex; flex-direction: column; }
.compact .sd-facts dt { font-size: 0.64rem; }
</style>
