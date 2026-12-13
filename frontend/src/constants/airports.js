export const AIRPORTS = [
  { code: 'DEL', city: 'New Delhi',  name: 'Indira Gandhi International' },
  { code: 'BOM', city: 'Mumbai',     name: 'Chhatrapati Shivaji Maharaj International' },
  { code: 'BLR', city: 'Bengaluru', name: 'Kempegowda International' },
  { code: 'MAA', city: 'Chennai',    name: 'Chennai International' },
  { code: 'HYD', city: 'Hyderabad', name: 'Rajiv Gandhi International' },
  { code: 'CCU', city: 'Kolkata',    name: 'Netaji Subhas Chandra Bose International' },
]

export const AIRPORT_MAP = Object.fromEntries(AIRPORTS.map(a => [a.code, a]))

export function cityName(code) {
  return AIRPORT_MAP[code]?.city ?? code
}

export function formatDuration(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h}h ${m}m` : `${h}h`
}

export function formatTime(iso) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function formatDate(iso) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatPrice(n) {
  return '₹' + n.toLocaleString('en-IN')
}
