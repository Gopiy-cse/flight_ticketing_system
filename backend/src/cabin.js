// Seat features and seat prices for the Boeing 737-800 cabin.
// Row positions mirror the 3D cabin (cabRowX in frontend/src/components/PlaneViewer3D.vue),
// so what a seat's details say matches what its POV shows. Units are metres along the cabin.

export const EXIT_ROWS = [18, 19]
const BULKHEAD_ROW = 6          // first economy row, behind the class divider
const FRONT_ROWS   = [7, 10]    // economy rows sold as "front of cabin"
const WING_ROWS    = [14, 21]   // rows beside the wing
const QUIET_ROWS   = [7, 12]    // ahead of the engines, away from galleys and toilets
const NO_RECLINE   = [17, 18]   // rows directly in front of an exit row
const LAST_ROW     = 30

export const SURCHARGES = { legroom: 899, front: 399, window: 299, aisle: 199 }

const FRONT_TOILET_X = 21.5, REAR_TOILET_X = -8.7
const EXIT_GAP = 0.18 // extra pitch ahead of each exit row

export const rowX = r => (r <= 5
  ? 20 - (r - 1) * 1.5
  : 12 - (r - 6) * 0.8 - EXIT_ROWS.filter(e => r >= e).length * EXIT_GAP)

const within = (r, [a, b]) => r >= a && r <= b

function position(seat) {
  if (seat.seat_class === 'business') return seat.col === 'A' || seat.col === 'E' ? 'window' : 'aisle'
  if (seat.col === 'A' || seat.col === 'F') return 'window'
  return seat.col === 'C' || seat.col === 'D' ? 'aisle' : 'middle'
}

export function seatFeatures(seat) {
  const r = seat.row
  const pos = position(seat)
  const notes = []

  if (seat.seat_class === 'business') {
    const metres = Math.round(FRONT_TOILET_X - rowX(r))
    if (r === 1) notes.push('First row: nobody in front, but closest to the galley and toilet.')
    return {
      position: pos, extra_legroom: false, exit_row: false, bulkhead: r === 1, front: false,
      over_wing: false, quiet_zone: true, near_toilets: r === 1,
      legroom_in: 58, legroom_label: 'Business', recline_in: 8, recline_label: 'Deep',
      toilet: { where: 'front', rows: r, metres },
      notes,
    }
  }

  const exit = EXIT_ROWS.includes(r)
  const bulkhead = r === BULKHEAD_ROW
  const over_wing = within(r, WING_ROWS)
  const toiletRows = LAST_ROW + 1 - r
  const near_toilets = toiletRows <= 3

  let recline_in = 4, recline_label = 'Standard'
  if (NO_RECLINE.includes(r)) { recline_in = 0; recline_label = 'None' }
  else if (r === LAST_ROW) { recline_in = 2; recline_label = 'Limited' }

  if (exit) notes.push('Exit row: travellers must be 15+ and able to help in an emergency. No bags under the seat in front.')
  if (bulkhead) notes.push('Bulkhead: the tray table folds out of the armrest, and there is no seat in front for bags.')
  if (r === 17) notes.push("Doesn't recline because the exit row is behind it.")
  if (r === LAST_ROW) notes.push('Last row: limited recline, right next to the rear toilets.')
  else if (near_toilets) notes.push('Close to the rear toilets, so expect some foot traffic.')
  if (over_wing && pos === 'window') notes.push('The wing blocks part of the window view.')

  return {
    position: pos,
    extra_legroom: exit || bulkhead,
    exit_row: exit,
    bulkhead,
    front: within(r, FRONT_ROWS),
    over_wing,
    quiet_zone: within(r, QUIET_ROWS),
    near_toilets,
    legroom_in: exit ? 38 : bulkhead ? 36 : 31,
    legroom_label: exit || bulkhead ? 'Extra' : 'Standard',
    recline_in, recline_label,
    toilet: { where: 'rear', rows: toiletRows, metres: Math.max(1, Math.round(rowX(r) - REAR_TOILET_X)) },
    notes,
  }
}

// Business seats are all the same price; economy seats add up a surcharge for each perk.
export function seatPricing(flight, seat, features = seatFeatures(seat)) {
  const base_price = seat.seat_class === 'business' ? flight.price_business : flight.price_economy
  const extras = []
  if (seat.seat_class === 'economy') {
    if (features.extra_legroom)
      extras.push({ code: 'legroom', label: features.exit_row ? 'Extra legroom (exit row)' : 'Extra legroom (bulkhead)', amount: SURCHARGES.legroom })
    if (features.front) extras.push({ code: 'front', label: 'Front of cabin', amount: SURCHARGES.front })
    if (features.position === 'window') extras.push({ code: 'window', label: 'Window seat', amount: SURCHARGES.window })
    if (features.position === 'aisle') extras.push({ code: 'aisle', label: 'Aisle seat', amount: SURCHARGES.aisle })
  }
  const seat_fee = extras.reduce((s, e) => s + e.amount, 0)
  return { base_price, seat_fee, extras, price: base_price + seat_fee }
}

export function withSeatInfo(flight, seat) {
  const features = seatFeatures(seat)
  return { ...seat, ...seatPricing(flight, seat, features), features }
}
