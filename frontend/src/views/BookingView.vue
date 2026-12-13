<template>
  <div class="checkout-page">
    <div class="checkout-container">

      <header class="checkout-header">
        <button class="btn-back" @click="router.back()" aria-label="Back to seat selection">
          <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <div>
          <h1 class="page-title">Checkout</h1>
          <p class="page-sub">
            {{ bookingStore.isRoundTrip ? 'Round trip' : 'One-way' }} ·
            {{ paxCount }} passenger{{ paxCount > 1 ? 's' : '' }}
          </p>
        </div>
      </header>

      <div v-if="restoring" class="state"><div class="spinner"></div><p>Loading your seat hold…</p></div>

      <div v-else-if="!hold && !expired" class="empty-guard glass">
        <p>You don't have any seats on hold. Pick your flight and seats first.</p>
        <button class="btn btn-primary" @click="router.push('/')">Search flights</button>
      </div>

      <template v-else-if="hold">
        <!-- Hold countdown -->
        <div class="hold-banner" :class="timerState" role="timer" aria-live="polite">
          <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
          </svg>
          <div class="hold-text">
            <strong>{{ timerState === 'ok' ? 'Your seats are held' : 'Hurry — your hold is ending' }}</strong>
            <span>Complete payment before the timer runs out or the seats are released to other travellers.</span>
          </div>
          <div class="hold-clock">{{ mmss }}</div>
          <div class="hold-progress"><span :style="{ width: progress + '%' }"></span></div>
        </div>

        <div class="checkout-grid">
          <div class="main-col">
            <!-- Passengers -->
            <section class="glass section">
              <h2 class="section-title">Passengers</h2>
              <p class="section-sub">Enter names exactly as on each traveller's government ID.</p>

              <div class="pax-list">
                <div v-for="(_, i) in names" :key="i" class="pax-row">
                  <div class="pax-head">
                    <span class="pax-num">Passenger {{ i + 1 }}</span>
                    <span v-if="i === 0" class="lead-badge">Lead</span>
                    <span class="pax-seats">
                      <span v-for="l in hold.legs" :key="l.leg" class="seat-chip" :class="l.seats[i].seat_class">
                        {{ legShort(l) }} {{ l.seats[i].seat_number }}
                      </span>
                    </span>
                  </div>
                  <input
                    v-model="names[i]" type="text" :placeholder="i === 0 ? 'e.g. Priya Sharma' : 'Full name'"
                    autocomplete="name" maxlength="60"
                    :class="{ invalid: showErr(`name${i}`) && nameError(i) }"
                    @blur="touched[`name${i}`] = true"
                  />
                  <span v-if="showErr(`name${i}`) && nameError(i)" class="field-error">{{ nameError(i) }}</span>
                </div>
              </div>

              <h3 class="sub-title">Contact for this booking</h3>
              <div class="two-col">
                <div class="field">
                  <label for="email">Email</label>
                  <input id="email" v-model="contact.email" type="email" placeholder="priya@example.com" autocomplete="email"
                    :class="{ invalid: showErr('email') && !emailOk }" @blur="touched.email = true" />
                  <span v-if="showErr('email') && !emailOk" class="field-error">Enter a valid email</span>
                </div>
                <div class="field">
                  <label for="phone">Phone</label>
                  <input id="phone" v-model="contact.phone" type="tel" placeholder="+91 98765 43210" autocomplete="tel"
                    :class="{ invalid: showErr('phone') && !phoneOk }" @blur="touched.phone = true" />
                  <span v-if="showErr('phone') && !phoneOk" class="field-error">Enter a valid phone number</span>
                </div>
              </div>

              <!-- Exit-row seats come with safety duties, so the traveller must accept them -->
              <label v-if="exitSeats.length" class="exit-ack" :class="{ invalid: attempted && !exitAck }">
                <input v-model="exitAck" type="checkbox" />
                <span>
                  <strong>Exit row {{ exitSeats.join(', ') }}</strong>
                  I confirm that whoever sits in {{ exitSeats.length > 1 ? 'these seats is' : 'this seat is' }} 15 or older,
                  able and willing to help open the exit in an emergency, and not travelling with an infant or a pet.
                </span>
              </label>
              <span v-if="attempted && exitSeats.length && !exitAck" class="field-error">
                Please confirm the exit-row rules, or go back and pick a different seat.
              </span>
            </section>

            <!-- Meals & bags -->
            <section class="glass section">
              <h2 class="section-title">Meals &amp; bags</h2>
              <p class="section-sub">
                Economy includes {{ catalog?.included.economy.bag_kg ?? 15 }} kg of checked baggage.
                Business includes {{ catalog?.included.business.bag_kg ?? 30 }} kg and a meal.
                Add extras for each traveller on each flight.
              </p>

              <p v-if="catalogError" class="field-error">{{ catalogError }}</p>
              <div v-else-if="!catalog" class="addon-loading"><span class="spinner small"></span> Loading options…</div>

              <div v-else class="addon-list">
                <div v-for="(_, i) in names" :key="i" class="addon-pax">
                  <div class="addon-pax-name">{{ names[i]?.trim() || `Passenger ${i + 1}` }}</div>

                  <div v-for="l in hold.legs" :key="l.leg" class="addon-leg">
                    <div class="addon-leg-label">
                      {{ l.flight.origin }} → {{ l.flight.destination }}
                      <span class="seat-chip" :class="l.seats[i].seat_class">{{ l.seats[i].seat_number }}</span>
                    </div>

                    <div class="addon-row">
                      <span class="addon-kind">Meal</span>
                      <div class="chips" role="radiogroup" :aria-label="`Meal for passenger ${i + 1}, ${l.leg}`">
                        <button type="button" role="radio" class="chip" :aria-checked="pick(i, l).meal === null"
                          @click="pick(i, l).meal = null">
                          {{ mealIncluded(l.seats[i]) ? "Chef's choice" : 'No meal' }}
                        </button>
                        <button v-for="m in catalog.meals" :key="m.code" type="button" role="radio" class="chip"
                          :aria-checked="pick(i, l).meal === m.code" @click="pick(i, l).meal = m.code">
                          {{ m.label }} <em>{{ mealIncluded(l.seats[i]) ? 'Included' : formatPrice(m.price) }}</em>
                        </button>
                      </div>
                    </div>

                    <div class="addon-row">
                      <span class="addon-kind">Bags</span>
                      <div class="chips" role="radiogroup" :aria-label="`Checked bags for passenger ${i + 1}, ${l.leg}`">
                        <button type="button" role="radio" class="chip" :aria-checked="pick(i, l).bag === null"
                          @click="pick(i, l).bag = null">
                          {{ catalog.included[l.seats[i].seat_class].bag_kg }} kg included
                        </button>
                        <button v-for="b in catalog.bags" :key="b.code" type="button" role="radio" class="chip"
                          :aria-checked="pick(i, l).bag === b.code" @click="pick(i, l).bag = b.code">
                          {{ b.label }} <em>{{ formatPrice(b.price) }}</em>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- Payment -->
            <section class="glass section">
              <div class="pay-title-row">
                <h2 class="section-title">Card payment</h2>
                <span class="secure-note">
                  <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/></svg>
                  Test mode · only the last 4 digits are stored
                </span>
              </div>

              <div class="pay-grid">
                <PaymentCard
                  :number="cardDigits" :name="cardName" :expiry="expiry" :cvv="cvv"
                  :brand="brand" :flipped="cvvFocused"
                />

                <div class="card-form">
                  <div class="field">
                    <label for="cc-number">Card number</label>
                    <div class="input-wrap">
                      <input
                        id="cc-number" :value="cardDisplay" inputmode="numeric" autocomplete="cc-number"
                        placeholder="1234 5678 9012 3456"
                        :class="{ invalid: numberShownError, valid: numberValid }"
                        @input="onCardInput" @blur="touched.number = true"
                      />
                      <span v-if="brand" class="brand-tag">{{ brand === 'amex' ? 'Amex' : BRAND_LABEL[brand] }}</span>
                    </div>
                    <span v-if="numberShownError" class="field-error">{{ numberShownError }}</span>
                    <span v-else-if="numberValid" class="field-ok">✓ Luhn check passed</span>
                  </div>

                  <div class="field">
                    <label for="cc-name">Name on card</label>
                    <input id="cc-name" v-model="cardName" autocomplete="cc-name" placeholder="PRIYA SHARMA" maxlength="40"
                      :class="{ invalid: showErr('cardName') && !cardName.trim() }" @blur="touched.cardName = true" />
                    <span v-if="showErr('cardName') && !cardName.trim()" class="field-error">Name on card is required</span>
                  </div>

                  <div class="two-col">
                    <div class="field">
                      <label for="cc-exp">Expiry</label>
                      <input id="cc-exp" :value="expiry" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY"
                        :class="{ invalid: showErr('expiry') && expiryError }" @input="onExpiryInput" @blur="touched.expiry = true" />
                      <span v-if="showErr('expiry') && expiryError" class="field-error">{{ expiryError }}</span>
                    </div>
                    <div class="field">
                      <label for="cc-cvv">CVV</label>
                      <input id="cc-cvv" :value="cvv" type="password" inputmode="numeric" autocomplete="cc-csc"
                        :placeholder="brand === 'amex' ? '4 digits' : '3 digits'"
                        :class="{ invalid: showErr('cvv') && cvvError }"
                        @input="onCvvInput" @focus="cvvFocused = true" @blur="cvvFocused = false; touched.cvv = true" />
                      <span v-if="showErr('cvv') && cvvError" class="field-error">{{ cvvError }}</span>
                    </div>
                  </div>

                  <div class="test-cards">
                    <span>Test cards:</span>
                    <button v-for="t in TEST_CARDS" :key="t.number" type="button" class="test-chip"
                      :class="{ decline: t.label === 'Declined' }" @click="fillTestCard(t)">{{ t.label }}</button>
                  </div>
                </div>
              </div>

              <div v-if="attempted && !formValid" class="api-error" role="alert">
                <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>
                Please fix the highlighted fields.
              </div>
              <div v-else-if="payError" class="api-error" role="alert">
                <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>
                {{ payError }}
              </div>

              <button class="btn btn-primary pay-btn" :disabled="paying" @click="pay">
                <span v-if="paying" class="spinner small"></span>
                {{ paying ? 'Processing payment…' : `Pay ${formatPrice(grandTotal)}` }}
              </button>
            </section>
          </div>

          <!-- Summary -->
          <aside class="summary-col">
            <div v-for="l in hold.legs" :key="l.leg" class="glass summary-card">
              <div class="summary-title">{{ l.leg === 'return' ? 'Return' : 'Outbound' }} · {{ l.flight.flight_number }}</div>
              <div class="route">
                <div>
                  <div class="time">{{ formatTime(l.flight.departure_time) }}</div>
                  <div class="iata">{{ l.flight.origin }}</div>
                </div>
                <div class="route-mid">
                  <span>{{ formatDuration(l.flight.departure_time, l.flight.arrival_time) }}</span>
                  <div class="track"><i></i></div>
                </div>
                <div class="right">
                  <div class="time">{{ formatTime(l.flight.arrival_time) }}</div>
                  <div class="iata">{{ l.flight.destination }}</div>
                </div>
              </div>
              <div class="flight-date">{{ formatDate(l.flight.departure_time) }}</div>
              <div class="seat-list">
                <span v-for="s in l.seats" :key="s.seat_number" class="seat-chip" :class="s.seat_class">{{ s.seat_number }}</span>
              </div>
            </div>

            <div class="glass summary-card">
              <div class="summary-title">Price breakdown</div>
              <div v-for="line in priceLines" :key="line.key" class="price-line">
                <span>{{ line.label }}</span><span>{{ formatPrice(line.amount) }}</span>
              </div>
              <div v-if="extrasTotals.seats" class="price-line"><span>Seat choices</span><span>{{ formatPrice(extrasTotals.seats) }}</span></div>
              <div v-if="extrasTotals.meals" class="price-line"><span>Meals</span><span>{{ formatPrice(extrasTotals.meals) }}</span></div>
              <div v-if="extrasTotals.bags" class="price-line"><span>Extra baggage</span><span>{{ formatPrice(extrasTotals.bags) }}</span></div>
              <div class="price-line muted"><span>Taxes &amp; fees</span><span>Included</span></div>
              <div class="price-line total"><span>Total</span><span>{{ formatPrice(grandTotal) }}</span></div>
            </div>
          </aside>
        </div>
      </template>
    </div>

    <!-- Hold expired -->
    <div v-if="expired" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="exp-title">
      <div class="modal glass">
        <div class="modal-icon">⏱</div>
        <h2 id="exp-title">Your seat hold expired</h2>
        <p>The 10 minutes ran out, so your seats were released. Pick seats again to continue — no payment was taken.</p>
        <button class="btn btn-primary" @click="chooseSeatsAgain">Choose seats again</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter, onBeforeRouteLeave } from 'vue-router'
import PaymentCard from '@/components/PaymentCard.vue'
import { useBookingStore } from '@/stores/bookingStore'
import api from '@/api'
import {
  cardBrand, BRAND_LABEL, maxLength, cvvLength, formatCardNumber,
  validateNumber, validateExpiry, validateCvv, TEST_CARDS,
} from '@/utils/card'

const HOLD_MS = 10 * 60 * 1000
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^\+?[\d\s-]{7,20}$/

const router = useRouter()
const bookingStore = useBookingStore()
const hold = computed(() => bookingStore.hold)

const restoring = ref(true)
const expired   = ref(false)
const paying    = ref(false)
const payError  = ref(null)
const attempted = ref(false)
let leavingForConfirmation = false

// ── Countdown ──
const now = ref(Date.now())
let tick
const remainingMs = computed(() => (hold.value ? Math.max(0, hold.value.expiresAt - now.value) : 0))
const mmss = computed(() => {
  const s = Math.ceil(remainingMs.value / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})
const timerState = computed(() => (remainingMs.value <= 60_000 ? 'critical' : remainingMs.value <= 120_000 ? 'warning' : 'ok'))
const progress = computed(() => Math.min(100, (remainingMs.value / HOLD_MS) * 100))
watch(remainingMs, ms => {
  if (hold.value && ms <= 0 && !paying.value) expired.value = true
})

// ── Passengers & contact ──
const paxCount = computed(() => hold.value?.legs[0].seats.length ?? bookingStore.passengers)
const names = ref([])
const contact = reactive({ email: '', phone: '' })
const touched = reactive({})
const showErr = key => attempted.value || touched[key]
const nameError = i => (names.value[i]?.trim().length >= 2 ? null : 'Enter the passenger\'s full name')
const emailOk = computed(() => EMAIL_RE.test(contact.email.trim()))
const phoneOk = computed(() => PHONE_RE.test(contact.phone.trim()))
const legShort = l => (hold.value.legs.length > 1 ? (l.leg === 'return' ? 'RET' : 'OUT') : 'Seat')

const exitAck = ref(false)
const exitSeats = computed(() =>
  hold.value?.legs.flatMap(l => l.seats.filter(s => s.features?.exit_row).map(s => s.seat_number)) ?? [])

// ── Meals & bags ──
const catalog = ref(null)
const catalogError = ref(null)
const addons = ref([]) // addons[i][leg] = { meal, bag }
const pick = (i, l) => addons.value[i][l.leg]
const mealIncluded = seat => catalog.value?.included[seat.seat_class].meal

const extrasTotals = computed(() => {
  const t = { seats: 0, meals: 0, bags: 0 }
  if (!hold.value) return t
  for (const l of hold.value.legs) {
    l.seats.forEach((s, i) => {
      t.seats += s.seat_fee ?? 0
      const p = addons.value[i]?.[l.leg]
      if (!p || !catalog.value) return
      if (p.meal && !mealIncluded(s)) t.meals += catalog.value.meals.find(m => m.code === p.meal).price
      if (p.bag) t.bags += catalog.value.bags.find(b => b.code === p.bag).price
    })
  }
  return t
})
// hold.total already includes the seat choices
const grandTotal = computed(() => (hold.value?.total ?? 0) + extrasTotals.value.meals + extrasTotals.value.bags)

// ── Card ──
const cardDigits = ref('')
const cardName   = ref('')
const expiry     = ref('')
const cvv        = ref('')
const cvvFocused = ref(false)
const serverErrors = reactive({})

const brand       = computed(() => cardBrand(cardDigits.value))
const cardDisplay = computed(() => formatCardNumber(cardDigits.value, brand.value))
const numberError = computed(() => serverErrors.card_number || validateNumber(cardDigits.value))
const numberValid = computed(() => !numberError.value)
const numberComplete = computed(() => cardDigits.value.length >= maxLength(brand.value) || (brand.value && cardDigits.value.length >= 15))
const numberShownError = computed(() =>
  numberError.value && (showErr('number') || numberComplete.value) ? numberError.value : null)
const expiryError = computed(() => serverErrors.expiry || validateExpiry(expiry.value))
const cvvError    = computed(() => serverErrors.cvv || validateCvv(cvv.value, brand.value))

function onCardInput(e) {
  let d = e.target.value.replace(/\D/g, '')
  d = d.slice(0, maxLength(cardBrand(d)))
  cardDigits.value = d
  delete serverErrors.card_number
  e.target.value = formatCardNumber(d, cardBrand(d))
  if (cvv.value.length > cvvLength(cardBrand(d))) cvv.value = cvv.value.slice(0, cvvLength(cardBrand(d)))
}
function onExpiryInput(e) {
  let d = e.target.value.replace(/\D/g, '').slice(0, 4)
  if (d.length === 1 && +d > 1) d = '0' + d
  const v = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
  expiry.value = v
  delete serverErrors.expiry
  e.target.value = v
}
function onCvvInput(e) {
  const v = e.target.value.replace(/\D/g, '').slice(0, cvvLength(brand.value))
  cvv.value = v
  delete serverErrors.cvv
  e.target.value = v
}
function fillTestCard(t) {
  cardDigits.value = t.number
  if (!cardName.value.trim()) cardName.value = (names.value[0] || 'Test Traveller').toUpperCase()
  if (!expiry.value) expiry.value = '12/30'
  cvv.value = cardBrand(t.number) === 'amex' ? '1234' : '123'
  for (const k of Object.keys(serverErrors)) delete serverErrors[k]
  payError.value = null
}

const formValid = computed(() =>
  names.value.every((_, i) => !nameError(i)) && emailOk.value && phoneOk.value
  && (!exitSeats.value.length || exitAck.value)
  && numberValid.value && cardName.value.trim() && !expiryError.value && !cvvError.value)

// ── Summary ──
const priceLines = computed(() => {
  if (!hold.value) return []
  return hold.value.legs.flatMap(l => {
    const byClass = {}
    for (const s of l.seats) (byClass[s.seat_class] ||= []).push(s)
    return Object.entries(byClass).map(([cls, seats]) => ({
      key: l.leg + cls,
      label: `${hold.value.legs.length > 1 ? (l.leg === 'return' ? 'Return · ' : 'Outbound · ') : ''}${seats.length} × ${cls === 'business' ? 'Business' : 'Economy'}`,
      amount: seats.reduce((sum, s) => sum + (s.base_price ?? s.price), 0),
    }))
  })
})

// ── Actions ──
async function pay() {
  attempted.value = true
  payError.value = null
  if (!formValid.value) return
  paying.value = true
  const res = await bookingStore.createBooking({
    contact: { email: contact.email.trim(), phone: contact.phone.trim() },
    passengerNames: names.value.map(n => n.trim()),
    addons: addons.value,
    exitRowAck: exitAck.value,
    payment: { card_number: cardDigits.value, expiry: expiry.value, cvv: cvv.value, card_name: cardName.value.trim() },
  })
  paying.value = false
  if (res.ok) {
    leavingForConfirmation = true
    router.push(`/confirmation/${res.data.booking_ref}`)
    return
  }
  if (res.status === 410) { bookingStore.dropHold(); expired.value = true; return }
  if (res.status === 422 && res.errors) Object.assign(serverErrors, res.errors)
  payError.value = bookingStore.error
}

function chooseSeatsAgain() {
  const last = bookingStore.tripLegs.at(-1)
  const flight = bookingStore.legs[last].flight
  bookingStore.dropHold()
  if (!flight) return router.push('/')
  router.push({
    path: `/flights/${flight.id}/seats`,
    query: { passengers: paxCount.value, leg: last, trip: bookingStore.tripType, ret: bookingStore.returnDate },
  })
}

onBeforeRouteLeave(async () => {
  if (!leavingForConfirmation && bookingStore.hold) await bookingStore.releaseHold()
})

function formatPrice(n) { return '₹' + Number(n).toLocaleString('en-IN') }
function formatTime(ts) { return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) }
function formatDate(ts) { return new Date(ts).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) }
function formatDuration(dep, arr) {
  const mins = Math.round((new Date(arr) - new Date(dep)) / 60000)
  return `${Math.floor(mins / 60)}h ${mins % 60}m`
}

onMounted(async () => {
  if (!bookingStore.hold) await bookingStore.restoreHold()
  restoring.value = false
  names.value = Array.from({ length: paxCount.value }, () => '')
  const legs = hold.value?.legs ?? []
  addons.value = names.value.map(() => Object.fromEntries(legs.map(l => [l.leg, { meal: null, bag: null }])))
  tick = setInterval(() => { now.value = Date.now() }, 250)
  api.getAddons()
    .then(({ data }) => { catalog.value = data })
    .catch(() => { catalogError.value = "Meal and bag options couldn't be loaded. You can still pay for your seats." })
})
onBeforeUnmount(() => clearInterval(tick))
</script>

<style scoped>
.checkout-page { min-height: calc(100vh - 60px); padding: 28px 24px 48px; background: var(--bg-page); } /* .main already pads for the navbar */
.checkout-container { max-width: 1120px; margin: 0 auto; }

.checkout-header { display: flex; align-items: flex-start; gap: 16px; margin-bottom: 20px; }
.btn-back {
  display: flex; align-items: center; justify-content: center;
  width: 40px; height: 40px; border-radius: 10px; flex-shrink: 0; margin-top: 4px;
  border: 1px solid var(--border); background: transparent; color: var(--text-2); cursor: pointer;
}
.btn-back:hover { background: rgba(255,255,255,0.06); color: var(--text-1); }
.page-title { font-size: 1.6rem; font-weight: 800; color: var(--text-1); margin: 0 0 4px; }
.page-sub { color: var(--text-2); font-size: 0.88rem; margin: 0; }

.state { min-height: 40vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; color: var(--text-2); }
.empty-guard { padding: 48px 32px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 20px; color: var(--text-2); }

/* Hold banner */
.hold-banner {
  position: sticky; top: 68px; z-index: 5;
  display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 4px 14px;
  padding: 14px 18px 18px; margin-bottom: 20px; border-radius: 14px; overflow: hidden;
  background: rgba(16,185,129,0.1); border: 1px solid rgba(16,185,129,0.35); color: #34d399;
  backdrop-filter: blur(10px);
}
.hold-banner.warning  { background: rgba(245,158,11,0.12); border-color: rgba(245,158,11,0.45); color: #fbbf24; }
.hold-banner.critical { background: rgba(239,68,68,0.12); border-color: rgba(239,68,68,0.5); color: #f87171; animation: pulse 1s ease-in-out infinite; }
@keyframes pulse { 50% { box-shadow: 0 0 0 4px rgba(239,68,68,0.15); } }
.hold-text { display: flex; flex-direction: column; gap: 2px; }
.hold-text strong { font-size: 0.92rem; }
.hold-text span { font-size: 0.78rem; color: var(--text-2); }
.hold-clock { font-family: ui-monospace, 'Courier New', monospace; font-size: 1.9rem; font-weight: 800; letter-spacing: 0.04em; }
.hold-progress { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: rgba(255,255,255,0.06); }
.hold-progress span { display: block; height: 100%; background: currentColor; transition: width 0.25s linear; }

/* Layout */
.checkout-grid { display: grid; grid-template-columns: 1fr 340px; gap: 24px; align-items: start; }
.main-col { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.section { padding: 26px 28px; }
.section-title { font-size: 1.1rem; font-weight: 700; color: var(--text-1); margin: 0 0 4px; }
.section-sub { font-size: 0.8rem; color: var(--text-3); margin: 0 0 20px; }
.sub-title { font-size: 0.82rem; font-weight: 700; color: var(--text-2); margin: 24px 0 12px; text-transform: uppercase; letter-spacing: 0.05em; }

.pax-list { display: flex; flex-direction: column; gap: 16px; }
.pax-row { display: flex; flex-direction: column; gap: 6px; }
.pax-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pax-num { font-size: 0.8rem; font-weight: 700; color: var(--text-2); }
.lead-badge { font-size: 0.62rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; padding: 2px 7px; border-radius: 100px; background: rgba(59,130,246,0.15); color: #60a5fa; }
.pax-seats { margin-left: auto; display: flex; gap: 6px; }

.seat-chip { font-size: 0.72rem; font-weight: 800; font-family: ui-monospace, monospace; padding: 2px 8px; border-radius: 6px; }
.seat-chip.economy  { background: rgba(59,130,246,0.12); color: #60a5fa; }
.seat-chip.business { background: rgba(245,158,11,0.15); color: #fbbf24; }

.two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.field label { font-size: 0.78rem; font-weight: 600; color: var(--text-2); }
input {
  width: 100%; background: rgba(255,255,255,0.04); border: 1px solid var(--border); border-radius: 10px;
  padding: 11px 14px; color: var(--text-1); font-size: 0.95rem; outline: none; transition: border-color 0.15s ease;
}
input::placeholder { color: var(--text-3); }
input:focus { border-color: var(--color-primary); background: rgba(59,130,246,0.05); }
input.invalid { border-color: #f87171; }
input.valid { border-color: rgba(16,185,129,0.6); }
.field-error { font-size: 0.74rem; color: #f87171; }
.field-ok { font-size: 0.74rem; color: #34d399; }

/* Exit row */
.exit-ack {
  display: flex; align-items: flex-start; gap: 12px; margin-top: 22px; padding: 14px 16px; border-radius: 12px; cursor: pointer;
  background: rgba(248,113,113,0.06); border: 1px solid rgba(248,113,113,0.3);
  font-size: 0.8rem; color: var(--text-2); line-height: 1.5;
}
.exit-ack.invalid { border-color: #f87171; }
.exit-ack input { width: 18px; height: 18px; flex-shrink: 0; margin-top: 2px; padding: 0; accent-color: #f87171; }
.exit-ack strong { display: block; color: #fca5a5; font-size: 0.82rem; }

/* Meals & bags */
.addon-loading { display: flex; align-items: center; gap: 10px; color: var(--text-3); font-size: 0.85rem; }
.addon-list { display: flex; flex-direction: column; gap: 18px; }
.addon-pax { display: flex; flex-direction: column; gap: 10px; padding-bottom: 18px; border-bottom: 1px solid var(--border); }
.addon-pax:last-child { padding-bottom: 0; border-bottom: none; }
.addon-pax-name { font-size: 0.88rem; font-weight: 700; color: var(--text-1); }
.addon-leg { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border-radius: 12px; background: rgba(255,255,255,0.02); border: 1px solid var(--border); }
.addon-leg-label { display: flex; align-items: center; gap: 8px; font-size: 0.75rem; font-weight: 700; color: var(--text-2); }
.addon-row { display: grid; grid-template-columns: 44px 1fr; align-items: start; gap: 10px; }
.addon-kind { font-size: 0.72rem; color: var(--text-3); padding-top: 7px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  padding: 6px 12px; border-radius: 100px; cursor: pointer; font-size: 0.78rem;
  border: 1px solid var(--border); background: transparent; color: var(--text-2); transition: var(--t);
}
.chip em { font-style: normal; color: var(--text-3); margin-left: 4px; font-size: 0.72rem; }
.chip:hover { border-color: rgba(59,130,246,0.5); color: var(--text-1); }
.chip[aria-checked="true"] { background: rgba(59,130,246,0.15); border-color: var(--color-primary); color: var(--text-1); }
.chip[aria-checked="true"] em { color: #93c5fd; }

/* Payment */
.pay-title-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 20px; }
.secure-note { display: inline-flex; align-items: center; gap: 6px; font-size: 0.74rem; color: var(--text-3); }
.pay-grid { display: grid; grid-template-columns: minmax(260px, 340px) 1fr; gap: 28px; align-items: start; }
.card-form { display: flex; flex-direction: column; gap: 14px; }
.input-wrap { position: relative; }
.input-wrap input { padding-right: 104px; font-family: ui-monospace, 'Courier New', monospace; letter-spacing: 0.06em; }
.brand-tag {
  position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
  font-size: 0.68rem; font-weight: 800; padding: 3px 8px; border-radius: 6px;
  background: rgba(255,255,255,0.08); color: var(--text-1);
}
.test-cards { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; font-size: 0.72rem; color: var(--text-3); }
.test-chip {
  padding: 3px 9px; border-radius: 100px; border: 1px dashed var(--border); background: transparent;
  color: var(--text-2); font-size: 0.72rem; cursor: pointer;
}
.test-chip:hover { border-color: var(--color-primary); color: var(--text-1); }
.test-chip.decline { color: #f87171; border-color: rgba(248,113,113,0.35); }

.api-error {
  display: flex; align-items: center; gap: 8px; margin-top: 18px; padding: 12px 16px; border-radius: 10px;
  background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.3); color: #f87171; font-size: 0.85rem;
}
.pay-btn {
  width: 100%; margin-top: 20px; padding: 14px 24px; font-size: 1.02rem; font-weight: 800;
  display: flex; align-items: center; justify-content: center; gap: 10px; border-radius: 12px;
}
.pay-btn:disabled { opacity: 0.6; cursor: wait; }
.spinner.small { width: 16px; height: 16px; }

/* Summary */
.summary-col { display: flex; flex-direction: column; gap: 16px; position: sticky; top: 170px; }
.summary-card { padding: 18px 20px; }
.summary-title { font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-3); margin-bottom: 14px; }
.route { display: flex; align-items: center; gap: 10px; }
.route .right { text-align: right; }
.time { font-size: 1.2rem; font-weight: 800; color: var(--text-1); }
.iata { font-size: 0.72rem; color: var(--text-3); font-weight: 700; letter-spacing: 0.08em; }
.route-mid { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 0.68rem; color: var(--text-3); }
.track { width: 100%; height: 1px; background: var(--border); position: relative; }
.track i { position: absolute; left: 50%; top: -3px; width: 7px; height: 7px; border-radius: 50%; background: var(--color-primary); }
.flight-date { font-size: 0.75rem; color: var(--text-2); margin: 10px 0; }
.seat-list { display: flex; flex-wrap: wrap; gap: 6px; }
.price-line { display: flex; justify-content: space-between; font-size: 0.82rem; color: var(--text-2); padding: 4px 0; }
.price-line.muted { color: var(--text-3); font-size: 0.75rem; }
.price-line.total { margin-top: 8px; padding-top: 12px; border-top: 1px solid var(--border); font-size: 1rem; font-weight: 800; color: var(--text-1); }

/* Modal */
.modal-backdrop { position: fixed; inset: 0; z-index: 50; background: rgba(2,6,23,0.72); display: flex; align-items: center; justify-content: center; padding: 20px; backdrop-filter: blur(4px); }
.modal { max-width: 420px; padding: 32px 28px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 12px; }
.modal-icon { font-size: 2.4rem; }
.modal h2 { font-size: 1.25rem; color: var(--text-1); margin: 0; }
.modal p { font-size: 0.88rem; color: var(--text-2); margin: 0 0 8px; }

@media (max-width: 980px) {
  .checkout-grid { grid-template-columns: 1fr; }
  .summary-col { position: static; order: -1; }
  .pay-grid { grid-template-columns: 1fr; }
}
@media (max-width: 560px) {
  .checkout-page { padding: 18px 14px 40px; }
  .section { padding: 20px 16px; }
  .two-col { grid-template-columns: 1fr; }
  .hold-banner { padding: 10px 14px 13px; }
  .hold-text span { display: none; }
  .hold-clock { font-size: 1.35rem; }
  .input-wrap input { letter-spacing: 0.02em; padding-right: 96px; font-size: 0.9rem; }
  .pax-seats { margin-left: 0; }
  .addon-leg { padding: 10px 12px; }
  .addon-row { grid-template-columns: 1fr; gap: 6px; }
  .addon-kind { padding-top: 0; }
}
</style>
