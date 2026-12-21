import { scripture } from './catalogue.js'

// The first import is a baseline. Only a new resource ID can be an arrival.
export function compare(before, after) {
  const old = new Map(before.map((b) => [b.id, b]))
  const fresh = []
  let updated = 0
  for (const b of after) {
    if (!old.has(b.id)) fresh.push(b.id)
    else if (JSON.stringify(old.get(b.id)) !== JSON.stringify(b)) updated++
    old.delete(b.id)
  }
  return { added: fresh.length, updated, removed: old.size, arrivals: before.length ? fresh : [] }
}

export function coverage(books) {
  const counts = new Map(scripture.map((s) => [s, 0]))
  let mapped = 0,
    unassigned = 0
  for (const b of books) {
    if (!b.commentary) continue
    if (b.scriptures.length) mapped++
    else unassigned++
    for (const name of b.scriptures) counts.set(name, counts.get(name) + 1)
  }
  return { counts, mapped, unassigned }
}
