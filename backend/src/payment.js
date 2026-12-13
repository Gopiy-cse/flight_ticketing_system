import { randomBytes } from 'node:crypto'

// Simulated card gateway. Only brand + last 4 ever leave this module; the full number and CVV are never stored or logged.

export function luhnValid(digits) {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9 }
    sum += d
  }
  return sum % 10 === 0
}

export function cardBrand(digits) {
  if (/^3[47]/.test(digits)) return 'amex'
  if (/^4/.test(digits)) return 'visa'
  const p2 = +digits.slice(0, 2), p4 = +digits.slice(0, 4)
  if ((p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720)) return 'mastercard'
  if (/^(6011|64[4-9])/.test(digits)) return 'discover'
  if (/^(60|65|81|82|508)/.test(digits)) return 'rupay'
  return null
}

const LENGTHS = { visa: [13, 16, 19], mastercard: [16], amex: [15], rupay: [16], discover: [16, 17, 18, 19] }

export function validateCard({ card_number, expiry, cvv, card_name } = {}) {
  const errors = {}
  const digits = String(card_number ?? '').replace(/[\s-]/g, '')
  const brand = /^\d+$/.test(digits) ? cardBrand(digits) : null

  if (!/^\d{12,19}$/.test(digits)) errors.card_number = 'Card number must be 12–19 digits'
  else if (!brand) errors.card_number = 'Unsupported card type'
  else if (!LENGTHS[brand].includes(digits.length)) errors.card_number = 'Card number length is invalid for this card type'
  else if (!luhnValid(digits)) errors.card_number = 'Card number is invalid'

  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(String(expiry ?? ''))
  if (!m || +m[1] < 1 || +m[1] > 12) errors.expiry = 'Expiry must be MM/YY'
  else {
    const endOfMonth = new Date(2000 + +m[2], +m[1], 1)
    if (endOfMonth <= new Date()) errors.expiry = 'Card has expired'
  }

  const cvvLen = brand === 'amex' ? 4 : 3
  if (!new RegExp(`^\\d{${cvvLen}}$`).test(String(cvv ?? ''))) errors.cvv = `CVV must be ${cvvLen} digits`

  if (!String(card_name ?? '').trim()) errors.card_name = 'Name on card is required'

  return { ok: !Object.keys(errors).length, errors, brand, digits }
}

// Published test numbers that trigger declines; everything else that validates is approved.
const DECLINES = {
  '4000000000000002': 'Your card was declined.',
  '4000000000009995': 'Your card has insufficient funds.',
}

export function charge({ digits, brand }) {
  const reason = DECLINES[digits]
  if (reason) return { approved: false, reason }
  return {
    approved: true,
    brand,
    last4: digits.slice(-4),
    payment_ref: 'PAY_' + randomBytes(8).toString('hex').toUpperCase(),
  }
}
