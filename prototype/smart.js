import { msg } from './languages.js'
import { filterNames, groupValues, matchBooks, rooms } from './catalogue.js'
import { deskShelf, workingShelf } from './discovery.js'

export const ruleFields = { rooms: msg('Library section'), ...filterNames }

// Rules are data, never expressions. A section and a focused group are conditions
// too, including when a second filter targets the same multi-valued field.
export function validRule(rule) {
  return !!(
    rule &&
    typeof rule.q === 'string' &&
    Array.isArray(rule.filters) &&
    (rule.q.trim() || rule.filters.length) &&
    rule.filters.every(
      (f) =>
        typeof f?.field === 'string' &&
        Object.hasOwn(ruleFields, f.field) &&
        typeof f.value === 'string' &&
        !!f.value.trim() &&
        (f.field !== 'rooms' || rooms.some((r) => r.id === f.value))
    )
  )
}

export function ruleFromView({ place, group, focus, filters, q }) {
  const section = rooms.find((r) => r.id === place)
  if (!section && place !== 'all' && place !== 'search') return null
  const rule = { q: q.trim(), filters: [] }
  function add(field, value) {
    if (value && !rule.filters.some((f) => f.field === field && f.value === value))
      rule.filters.push({ field, value })
  }
  if (section) add('rooms', section.id)
  if (group !== 'all') add(group, focus)
  for (const [key, value] of Object.entries(filters)) add(key, value)
  return validRule(rule) ? rule : null
}

export function smartBooks(lib, rule, desk = []) {
  if (!validRule(rule)) return []
  let matches = rule.q ? matchBooks(lib.books, rule.q, {}) : lib.books
  for (const { field, value } of rule.filters) {
    if (field === 'discovery' && value === deskShelf) {
      matches = workingShelf(matches, desk.map((id) => lib.byId.get(id)).filter(Boolean))
    } else {
      matches = matches.filter((b) => groupValues(b, field).includes(value))
    }
  }
  return matches
}

export function resolveProjects(projects, lib, desk) {
  return projects.map((project) =>
    project.rule ? { ...project, ids: smartBooks(lib, project.rule, desk).map((b) => b.id) } : project
  )
}

// localStorage only needs the rules. Backups carry the currently matched IDs
// too so older versions of Folio can show a fixed snapshot.
export function shelfDefinitions(projects) {
  return projects.map((p) => (p.rule ? { ...p, ids: [] } : p))
}
