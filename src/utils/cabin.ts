import type { SeatClass } from '../types'

// Cabin geometry in metres. Row 1 is at z = 0, rows run toward +z (the tail).
// Seats face -z (the cockpit).
export const ROW_PITCH = 0.8
export const SEAT_PITCH = 0.52
export const AISLE_HALF = 0.35
export const CABIN_RADIUS = 2.3

const COLS = 'ABCDEF' // 3-3 layout: A B C | aisle | D E F
const BUSINESS_X = [-1.52, -0.82, -0.3, 0.3, 0.82, 1.52]

export const rowZ = (row: number) => (row - 1) * ROW_PITCH

export function seatX(col: string, seatClass: SeatClass = 'ECONOMY') {
  const i = COLS.indexOf(col)
  if (seatClass === 'BUSINESS') return BUSINESS_X[i] ?? 0
  const left = i < 3
  const k = left ? 2 - i : i - 3 // seats away from the aisle
  const x = AISLE_HALF + SEAT_PITCH / 2 + k * SEAT_PITCH
  return left ? -x : x
}
