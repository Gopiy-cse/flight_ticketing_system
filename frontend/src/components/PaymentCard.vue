<template>
  <div class="card-scene" :class="{ flipped }">
    <div class="card-inner">
      <!-- Front -->
      <div class="face front" :class="brandClass">
        <div class="sheen"></div>
        <div class="top-row">
          <svg class="chip" viewBox="0 0 48 36" aria-hidden="true">
            <defs>
              <linearGradient id="chipGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#f6e27a" /><stop offset="0.5" stop-color="#d4a72c" /><stop offset="1" stop-color="#f3d77a" />
              </linearGradient>
            </defs>
            <rect x="1" y="1" width="46" height="34" rx="6" fill="url(#chipGold)" stroke="#a8841f" stroke-width="1" />
            <path d="M1 12h14M1 24h14M33 12h14M33 24h14M15 1v34M33 1v34M15 18h18" stroke="#a8841f" stroke-width="1.2" fill="none" />
          </svg>
          <svg class="contactless" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8.5 7.5a6 6 0 010 9M12 5a9.5 9.5 0 010 14M15.5 2.5a13 13 0 010 19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
          <div class="brand-logo">
            <span v-if="brand === 'visa'" class="logo-visa">VISA</span>
            <span v-else-if="brand === 'mastercard'" class="logo-mc"><i></i><i></i></span>
            <span v-else-if="brand === 'amex'" class="logo-amex">AMEX</span>
            <span v-else-if="brand === 'rupay'" class="logo-rupay">RuPay<b></b></span>
            <span v-else-if="brand === 'discover'" class="logo-discover">DISC<b></b>VER</span>
          </div>
        </div>

        <div class="number" aria-label="Card number">
          <span v-for="(g, i) in groups" :key="i" class="group">{{ g }}</span>
        </div>

        <div class="bottom-row">
          <div class="field">
            <span class="label">Card holder</span>
            <span class="value name">{{ name.trim() || 'YOUR NAME' }}</span>
          </div>
          <div class="field right">
            <span class="label">Expires</span>
            <span class="value">{{ expiry || 'MM/YY' }}</span>
          </div>
        </div>
      </div>

      <!-- Back -->
      <div class="face back" :class="brandClass">
        <div class="stripe"></div>
        <div class="sig-row">
          <div class="signature"><span>{{ name.trim() || 'Authorised signature' }}</span></div>
          <div class="cvv-box">
            <span class="label">CVV</span>
            <span class="cvv">{{ cvvMask }}</span>
          </div>
        </div>
        <p class="back-note">Simulated test payment · no real charge is made</p>
        <div class="brand-logo back-logo">
          <span v-if="brand === 'visa'" class="logo-visa">VISA</span>
          <span v-else-if="brand === 'mastercard'" class="logo-mc"><i></i><i></i></span>
          <span v-else-if="brand === 'amex'" class="logo-amex">AMEX</span>
          <span v-else-if="brand === 'rupay'" class="logo-rupay">RuPay<b></b></span>
          <span v-else-if="brand === 'discover'" class="logo-discover">DISC<b></b>VER</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  number:  { type: String,  default: '' }, // digits only
  name:    { type: String,  default: '' },
  expiry:  { type: String,  default: '' },
  cvv:     { type: String,  default: '' },
  brand:   { type: String,  default: null },
  flipped: { type: Boolean, default: false },
})

const brandClass = computed(() => props.brand || 'generic')

const groups = computed(() => {
  const sizes = props.brand === 'amex' ? [4, 6, 5] : props.number.length > 16 ? [4, 4, 4, 4, 3] : [4, 4, 4, 4]
  let i = 0
  return sizes.map(n => {
    const part = props.number.slice(i, i + n).padEnd(n, '•')
    i += n
    return part
  })
})

const cvvMask = computed(() => {
  const n = props.brand === 'amex' ? 4 : 3
  return '•'.repeat(props.cvv.length).padEnd(n, '·')
})
</script>

<style scoped>
.card-scene {
  width: 100%; max-width: 360px; aspect-ratio: 1.586;
  perspective: 1200px; margin: 0 auto;
}
.card-inner {
  position: relative; width: 100%; height: 100%;
  transform-style: preserve-3d; transition: transform 0.7s cubic-bezier(.3,.7,.2,1);
}
.flipped .card-inner { transform: rotateY(180deg); }

.face {
  position: absolute; inset: 0; border-radius: 16px; overflow: hidden;
  backface-visibility: hidden; -webkit-backface-visibility: hidden;
  color: #fff; padding: 20px 22px;
  box-shadow: 0 18px 40px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.12);
  display: flex; flex-direction: column; justify-content: space-between;
  transition: background 0.5s ease;
}
.back { transform: rotateY(180deg); padding: 0; justify-content: flex-start; }

/* Brand themes */
.generic    { background: linear-gradient(135deg, #1e293b 0%, #334155 60%, #475569 100%); }
.visa       { background: linear-gradient(135deg, #141a5e 0%, #2546c4 55%, #5d86ff 100%); }
.mastercard { background: linear-gradient(135deg, #17171c 0%, #34343e 60%, #5a4433 100%); }
.amex       { background: linear-gradient(135deg, #0b5263 0%, #2a8ea3 60%, #85c9d6 100%); }
.rupay      { background: linear-gradient(135deg, #0a3a2c 0%, #11704e 55%, #d9732a 120%); }
.discover   { background: linear-gradient(135deg, #252525 0%, #463729 60%, #f48024 140%); }

.sheen {
  position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(circle at 85% -10%, rgba(255,255,255,0.28), transparent 45%),
    radial-gradient(circle at -10% 110%, rgba(255,255,255,0.12), transparent 45%);
}

.top-row { display: flex; align-items: center; gap: 12px; position: relative; }
.chip { width: 46px; height: 34px; }
.contactless { width: 24px; height: 24px; color: rgba(255,255,255,0.8); }
.brand-logo { margin-left: auto; display: flex; align-items: center; height: 30px; }

.logo-visa { font-style: italic; font-weight: 900; font-size: 1.7rem; letter-spacing: -0.04em; font-family: Arial, sans-serif; }
.logo-mc { position: relative; width: 50px; height: 30px; display: inline-block; }
.logo-mc i { position: absolute; top: 0; width: 30px; height: 30px; border-radius: 50%; }
.logo-mc i:first-child { left: 0; background: #eb001b; }
.logo-mc i:last-child  { right: 0; background: #f79e1b; mix-blend-mode: screen; opacity: 0.95; }
.logo-amex {
  background: #fff; color: #016fd0; font-weight: 900; font-size: 0.85rem;
  padding: 4px 6px; border-radius: 3px; letter-spacing: 0.04em; font-family: Arial, sans-serif;
}
.logo-rupay { font-weight: 900; font-style: italic; font-size: 1.25rem; font-family: Arial, sans-serif; display: inline-flex; align-items: center; gap: 4px; }
.logo-rupay b { width: 0; height: 0; border-left: 9px solid #f47920; border-top: 7px solid transparent; border-bottom: 7px solid transparent; filter: drop-shadow(5px 0 0 #2a9d4a); }
.logo-discover { font-weight: 800; font-size: 0.95rem; letter-spacing: 0.05em; display: inline-flex; align-items: center; font-family: Arial, sans-serif; }
.logo-discover b { width: 12px; height: 12px; border-radius: 50%; background: #f48024; margin: 0 1px; display: inline-block; }

.number {
  display: flex; gap: 14px; position: relative;
  font-family: 'Courier New', ui-monospace, monospace; font-size: 1.32rem; font-weight: 700;
  letter-spacing: 0.08em; text-shadow: 0 2px 3px rgba(0,0,0,0.35);
}

.bottom-row { display: flex; justify-content: space-between; align-items: flex-end; position: relative; gap: 10px; }
.field { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.field.right { align-items: flex-end; }
.label { font-size: 0.55rem; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.7; }
.value { font-size: 0.88rem; font-weight: 700; letter-spacing: 0.06em; font-family: 'Courier New', ui-monospace, monospace; }
.value.name { text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 210px; }

/* Back */
.stripe { height: 44px; background: #0b0b0d; margin-top: 22px; }
.sig-row { display: flex; align-items: center; gap: 10px; padding: 16px 22px 0; }
.signature {
  flex: 1; height: 38px; border-radius: 4px; display: flex; align-items: center; padding: 0 10px;
  background: repeating-linear-gradient(-45deg, #f2f2f2 0 6px, #e4e4e4 6px 12px);
  color: #333; font-family: 'Brush Script MT', cursive; font-size: 1.05rem; overflow: hidden; white-space: nowrap;
}
.cvv-box { display: flex; flex-direction: column; align-items: center; gap: 3px; }
.cvv {
  background: #fff; color: #111; padding: 6px 10px; border-radius: 4px; min-width: 54px; text-align: center;
  font-family: 'Courier New', monospace; font-weight: 700; letter-spacing: 0.2em;
}
.back-note { padding: 12px 22px 0; font-size: 0.62rem; opacity: 0.6; }
.back-logo { position: absolute; right: 22px; bottom: 16px; }

@media (max-width: 400px) {
  .number { font-size: 1.05rem; gap: 9px; }
  .face { padding: 16px 18px; }
}
</style>
