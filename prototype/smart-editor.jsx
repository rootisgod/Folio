import { useMemo } from 'react'
import { Plus, X } from 'lucide-react'
import { alphabetical, groupValues, rooms, scripture } from './catalogue.js'
import { discoverySections } from './discovery.js'
import { ruleFields } from './smart.js'
import { display, Picker, useLibrary } from './ui.jsx'

function label(field, value) {
  return field === 'rooms' ? rooms.find((r) => r.id === value)?.name : display(field, value)
}

export function describeRule(rule) {
  return [rule.q && '“' + rule.q + '”', ...rule.filters.map(({ field, value }) => label(field, value))]
    .filter(Boolean)
    .join(' · ')
}

function Condition({ field, value, change, remove }) {
  const { lib } = useLibrary()
  const choices = useMemo(() => {
    if (field === 'scriptures' && (!value || scripture.includes(value)))
      return scripture.map((name) => [name])
    // A saved rule must stay editable if its last matching book disappears.
    const values =
      field === 'discovery'
        ? discoverySections.flatMap(([, labels]) => labels)
        : field === 'rooms'
          ? rooms.map((r) => r.id)
          : lib.books.flatMap((b) => groupValues(b, field))
    const options = new Map()
    if (value) options.set(value, 0)
    for (const v of values) options.set(v, (options.get(v) || 0) + 1)
    return [...options].sort(([a], [b]) => alphabetical(label(field, a), label(field, b)))
  }, [lib, field, value])
  return (
    <div className="condition">
      <div className="condition-value">
        {ruleFields[field]}
        {choices.length > 80 ? (
          <Picker
            inline
            label={ruleFields[field]}
            options={choices}
            current={value}
            facet={field}
            pick={change}
          />
        ) : (
          <select
            aria-label={ruleFields[field]}
            value={value}
            onChange={(e) => change(e.target.value)}
            required
          >
            <option value="">Choose {ruleFields[field].toLowerCase()}…</option>
            {choices.map(([id]) => (
              <option key={id} value={id}>
                {label(field, id)}
              </option>
            ))}
          </select>
        )}
      </div>
      <button type="button" className="icon-btn" aria-label={'Remove ' + ruleFields[field]} onClick={remove}>
        <X />
      </button>
    </div>
  )
}

export function SmartEditor({ rule, setRule }) {
  const { lib } = useLibrary()
  const { q, filters } = rule
  const available = useMemo(
    () =>
      Object.keys(ruleFields).filter(
        (field) =>
          ['discovery', 'rooms', 'scriptures'].includes(field) ||
          lib.books.some((b) => groupValues(b, field).length)
      ),
    [lib]
  )
  const addable = available.filter((key) => !filters.some((f) => f.field === key))
  return (
    <fieldset className="smart-editor">
      <legend>Match all of these</legend>
      <input
        type="search"
        aria-label="Search words"
        placeholder="Search words (optional)"
        value={q}
        onChange={(e) => setRule({ ...rule, q: e.target.value })}
      />
      {filters.map((item, i) => (
        <Condition
          key={i}
          {...item}
          change={(value) => setRule({ q, filters: filters.map((f, j) => (i === j ? { ...f, value } : f)) })}
          remove={() => setRule({ q, filters: filters.filter((_, j) => i !== j) })}
        />
      ))}
      {!!addable.length && (
        <label className="add-condition">
          <Plus /> Add filter
          <select
            aria-label="Add filter"
            value=""
            onChange={(e) => setRule({ q, filters: [...filters, { field: e.target.value, value: '' }] })}
          >
            <option value="" disabled>
              Choose a filter
            </option>
            {addable.map((field) => (
              <option key={field} value={field}>
                {ruleFields[field]}
              </option>
            ))}
          </select>
        </label>
      )}
    </fieldset>
  )
}
