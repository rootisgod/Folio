import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight } from 'lucide-react'
import { SpineArt, binding } from './bindings.jsx'
import { digest } from './catalogue.js'
import { oneLine, useLibrary } from './ui.jsx'

export function useWidth(ref) {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const watch = new ResizeObserver(([info]) => setWidth(info.contentRect.width))
    watch.observe(el)
    setWidth(el.clientWidth)
    return () => watch.disconnect()
  }, [])
  return width
}
export const gap = 1
function Spine({ book, zoom, highlight, onDesk, open }) {
  const { w, h } = binding(book)
  const { put, setDialog } = useLibrary()
  const [pos, setPos] = useState(null)
  const timer = useRef()
  function reveal(e) {
    const el = e.currentTarget
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const bounds = el.getBoundingClientRect()
      setPos({
        left: Math.min(window.innerWidth - 294, Math.max(10, bounds.left + bounds.width / 2 - 142)),
        top: bounds.top > 137 ? bounds.top - 12 : bounds.bottom + 14,
        transform: bounds.top > 137 ? 'translateY(-100%)' : '',
      })
    }, 280)
  }
  function hide() {
    clearTimeout(timer.current)
    setPos(null)
  }
  function shortcut(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') {
      hide()
      return
    }
    if (e.key.toLowerCase() === 'd' || e.key.toLowerCase() === 'r') {
      e.preventDefault()
      if (e.repeat) return
      hide()
      if (e.key.toLowerCase() === 'd') put('desk', book.id, !onDesk)
      else setDialog({ type: 'collect', ids: [book.id], name: '' })
      return
    }
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault()
      hide()
      open(book, e)
      return
    }
    if (!['Home', 'End', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    const target = e.currentTarget
    const rows = Array.from(target.closest('main').querySelectorAll('.row-books'))
    const row = target.parentElement
    let next
    if (e.key === 'Home') next = row.firstElementChild
    else if (e.key === 'End') next = row.lastElementChild
    else if (e.key === 'ArrowLeft')
      next = target.previousElementSibling || rows[rows.indexOf(row) - 1]?.lastElementChild
    else if (e.key === 'ArrowRight')
      next = target.nextElementSibling || rows[rows.indexOf(row) + 1]?.firstElementChild
    else {
      const neighbour = rows[rows.indexOf(row) + (e.key === 'ArrowUp' ? -1 : 1)]
      const delta = (b) =>
        Math.abs(b.offsetLeft + b.offsetWidth / 2 - target.offsetLeft - target.offsetWidth / 2)
      if (neighbour) next = Array.from(neighbour.children).sort((a, b) => delta(a) - delta(b))[0]
    }
    if (next) {
      next.focus({ preventScroll: true })
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }
  useLayoutEffect(
    () => () => {
      clearTimeout(timer.current)
    },
    []
  )
  return (
    <button
      type="button"
      className={'spine ' + (highlight ? 'found' : '')}
      data-book={book.id}
      style={{ width: w * zoom, height: h * zoom }}
      aria-label={[book.title, oneLine(book), book.series].filter(Boolean).join(' · ')}
      onPointerEnter={reveal}
      onPointerLeave={hide}
      onFocus={reveal}
      onBlur={hide}
      onClick={(e) => {
        hide()
        open(book, e)
      }}
      onKeyDown={shortcut}
      aria-keyshortcuts="D R Shift+Enter"
      draggable
      onDragStart={(e) => {
        hide()
        e.dataTransfer.setData('application/x-folio-book', book.id)
        e.dataTransfer.effectAllowed = 'copy'
      }}
    >
      <SpineArt book={book} />
      {onDesk && <i className="ribbon" aria-label="On study desk" />}
      {pos &&
        createPortal(
          <span className="tip" style={pos}>
            <strong>{book.title}</strong>
            {oneLine(book) && <span>{oneLine(book)}</span>}
            {book.series && <small>{book.series}</small>}
          </span>,
          document.body
        )}
    </button>
  )
}
export function BindingPreview({ items, zoom = 0.62 }) {
  return (
    <div className="binding-preview" aria-hidden="true">
      {items.map((book) => {
        const { w, h } = binding(book)
        return (
          <div key={book.id} className="mini-spine" style={{ width: w * zoom, height: h * zoom }}>
            <SpineArt book={book} />
          </div>
        )
      })}
    </div>
  )
}

export function Rack({ items, zoom = 1, mark, feature = false, tag }) {
  const { workspace, inspect } = useLibrary()
  const height = Math.round((feature ? 314 : 318) * zoom)
  return (
    <div className={'rack ' + (feature ? 'hero-rack' : '')} style={{ height }}>
      <div className="row-books">
        {items.map((b) => (
          <Spine
            key={b.id}
            book={b}
            zoom={zoom}
            highlight={mark?.has(b.id)}
            onDesk={workspace.desk.includes(b.id)}
            open={inspect}
          />
        ))}
      </div>
      {tag && (
        <div className="plaque">
          <i />
          {tag}
          <i />
        </div>
      )}
    </div>
  )
}
export function fit(items, space, zoom) {
  let used = 0
  const visible = []
  for (const b of items) {
    used += binding(b).w * zoom + gap
    if (used > space && visible.length) break
    visible.push(b)
  }
  return visible
}
export function splitRows(items, space, zoom) {
  let rows = [],
    left = 0
  for (const book of items) {
    const size = binding(book).w * zoom + gap
    if (!rows.length || left < size) {
      rows.push([])
      left = space
    }
    rows.at(-1).push(book)
    left -= size
  }
  return rows
}

const opening = document
  .getElementById('library')
  .dataset.opening.split(' ')
  .map((id) => 'LLS:' + id)
export function discoveries(lib, seed) {
  const picks = seed === 0 ? opening.map((id) => lib.byId.get(id)).filter(Boolean) : []
  if (seed === 0 && !picks.length) {
    const sets = new Map()
    for (const b of lib.books)
      if (b.series) {
        if (!sets.has(b.series)) sets.set(b.series, [])
        sets.get(b.series).push(b)
      }
    for (const set of [...sets.values()].sort((a, b) => b.length - a.length).slice(0, 3))
      picks.push(...set.slice(0, 3))
  }
  const order = lib.books
    .filter((b) => !picks.includes(b))
    .map((b) => [digest(seed + '|' + b.id + '|' + seed) * Math.sin(b.hash * 91.1 + seed), b])
    .sort((a, b) => a[0] - b[0])
  const used = new Set()
  const fresh = [],
    others = []
  for (const [, b] of order) {
    const set = b.series || b.authors[0] || b.id
    if (used.has(set)) others.push(b)
    else {
      fresh.push(b)
      used.add(set)
    }
  }
  return picks.concat(fresh, others)
}
export function Featured({ books, tag = 'From the shelves' }) {
  const ref = useRef(null)
  const width = useWidth(ref)
  const zoom = Math.min(1.16, Math.max(0.82, width / 1100))
  const items = fit(books, width * 0.789, zoom)
  return (
    <div className="feature" ref={ref}>
      <Rack items={items} zoom={zoom} feature tag={tag} />
    </div>
  )
}
