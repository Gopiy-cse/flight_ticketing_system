// Meals and extra checked bags, bought per passenger for each flight of the trip.

export const MEALS = {
  veg:    { label: 'Vegetarian',     price: 350 },
  nonveg: { label: 'Non-vegetarian', price: 400 },
  jain:   { label: 'Jain',           price: 350 },
}

export const BAGS = {
  bag5:  { label: '+5 kg',  kg: 5,  price: 1800 },
  bag10: { label: '+10 kg', kg: 10, price: 3400 },
  bag15: { label: '+15 kg', kg: 15, price: 4800 },
}

// What every ticket already comes with
export const INCLUDED = {
  economy:  { bag_kg: 15, meal: false },
  business: { bag_kg: 30, meal: true },
}

export function addonCatalog() {
  return {
    meals: Object.entries(MEALS).map(([code, m]) => ({ code, ...m })),
    bags:  Object.entries(BAGS).map(([code, b]) => ({ code, ...b })),
    included: INCLUDED,
  }
}

// Validates one passenger's picks for one flight and prices them.
export function priceAddons(pick, seatClass) {
  const items = []
  const { meal = null, bag = null } = pick ?? {}
  if (meal !== null) {
    const m = MEALS[meal]
    if (!m) return { error: `Unknown meal "${meal}"` }
    items.push({ kind: 'meal', code: meal, label: `${m.label} meal`, price: INCLUDED[seatClass].meal ? 0 : m.price })
  }
  if (bag !== null) {
    const b = BAGS[bag]
    if (!b) return { error: `Unknown bag option "${bag}"` }
    items.push({ kind: 'bag', code: bag, label: `${b.label} checked bag`, price: b.price })
  }
  return { items }
}
