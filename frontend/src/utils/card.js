// Client-side card checks. The server re-validates everything; these only drive the UI.

export function luhnValid(digits) {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9 }
    sum += d
  }
  return digits.length > 0 && sum % 10 === 0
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

export const BRAND_LABEL = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', rupay: 'RuPay', discover: 'Discover' }
const LENGTHS = { visa: [13, 16, 19], mastercard: [16], amex: [15], rupay: [16], discover: [16, 17, 18, 19] }

export const maxLength = brand => Math.max(...(LENGTHS[brand] ?? [19]))
export const cvvLength = brand => (brand === 'amex' ? 4 : 3)

export function formatCardNumber(digits, brand) {
  if (brand === 'amex') return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ')
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ')
}

export function validateNumber(digits) {
  const brand = cardBrand(digits)
  if (!digits) return 'Card number is required'
  if (!brand) return 'Unsupported card type'
  if (!LENGTHS[brand].includes(digits.length)) return `${BRAND_LABEL[brand]} numbers are ${LENGTHS[brand].join(' or ')} digits`
  if (!luhnValid(digits)) return 'Card number is invalid (failed Luhn check)'
  return null
}

export function validateExpiry(value) {
  const m = /^(\d{2})\/(\d{2})$/.exec(value)
  if (!m) return 'Enter expiry as MM/YY'
  if (+m[1] < 1 || +m[1] > 12) return 'Month must be 01–12'
  if (new Date(2000 + +m[2], +m[1], 1) <= new Date()) return 'Card has expired'
  return null
}

export function validateCvv(value, brand) {
  const n = cvvLength(brand)
  return new RegExp(`^\\d{${n}}$`).test(value) ? null : `CVV must be ${n} digits`
}

export const TEST_CARDS = [
  { label: 'Visa', number: '4242424242424242' },
  { label: 'Mastercard', number: '5555555555554444' },
  { label: 'Amex', number: '378282246310005' },
  { label: 'RuPay', number: '6080321234567899' },
  { label: 'Declined', number: '4000000000000002' },
]
