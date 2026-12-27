import { t } from './i18n.js'
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, BookOpen, Pencil, Play, List, Headphones, Film } from 'lucide-react'
import { SpineArt, binding } from './bindings.jsx'
import { digest } from './catalogue.js'
import { centuryShelf, courseShelf, discoverySets, isGroupedShelf } from './discovery.js'
import { publicationYear } from './metadata.js'
import { oneLine, useLibrary } from './ui.jsx'
import { SelectionCheck } from './selection.jsx'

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

// Only the preview changes as the pointer crosses a shelf. Keep the books mounted
// and reuse one tooltip for both pointer and keyboard navigation.
const ShowTip = createContext(null)
export function SpineTooltips({ children }) {
  const { dialog, picks } = useLibrary()
  const [tip, setTip] = useState(null)
  const popup = useRef()
  useLayoutEffect(() => {
    if (!tip) return
    const { anchor } = tip
    const clear = () => setTip(null)
    if (dialog || !anchor.isConnected) return clear()
    function dismiss(event) {
      if (event.key !== 'Escape') return
      clear()
      if (!picks.active && !event.target.closest('input, textarea, select, .picker')) event.stopPropagation()
    }
    function position() {
      if (!anchor.isConnected) return clear()
      const book = anchor.getBoundingClientRect()
      const row = anchor.closest('.row-books').getBoundingClientRect()
      // Leave space for the lifted artwork. Use the row so short and tall books
      // share a baseline and the preview doesn't jump between sides.
      const above = row.top >= 160
      const x = Math.min(innerWidth - 294, Math.max(10, book.left + book.width / 2 - 142))
      const y = above ? row.top - 34 : Math.min(innerHeight - 128, row.bottom + 12)
      Object.assign(popup.current.style, {
        left: x + 'px',
        top: y + 'px',
        transform: above ? 'translateY(-100%)' : '',
      })
    }
    position()
    document.addEventListener('keydown', dismiss, true)
    window.addEventListener('scroll', position)
    window.addEventListener('resize', clear)
    window.addEventListener('blur', clear)
    return () => {
      document.removeEventListener('keydown', dismiss, true)
      window.removeEventListener('scroll', position)
      window.removeEventListener('resize', clear)
      window.removeEventListener('blur', clear)
    }
  }, [tip, dialog, children, picks.active])
  const book = tip?.book
  const byline = book && oneLine(book)
  return (
    <ShowTip.Provider value={setTip}>
      {children}
      {book &&
        createPortal(
          <span className="tip" ref={popup} aria-hidden="true">
            <strong>{book.title}</strong>
            {byline && <span>{byline}</span>}
            {(tip.note || book.series) && <small>{tip.note || book.series}</small>}
          </span>,
          document.body
        )}
    </ShowTip.Provider>
  )
}

const courseIcons = {
  Textbook: BookOpen,
  Activities: Pencil,
  Videos: Play,
  Audio: Headphones,
  Outline: List,
  Media: Film,
}

function Spine({ book, zoom, highlight, onDesk, open, discovery }) {
  const { w, h } = binding(book)
  const note = discovery && book.discoveryNotes[discovery]
  const Format = discovery === courseShelf && courseIcons[book.course.part]
  const { put, setDialog, picks, addBooks } = useLibrary()
  const setTip = useContext(ShowTip)
  function reveal(e) {
    if (!e.buttons && e.pointerType !== 'touch') setTip({ book, note, anchor: e.currentTarget })
  }
  function hide() {
    setTip(null)
  }
  function shortcut(e) {
    if (e.key === ' ' && !e.altKey) {
      e.preventDefault()
      if (!e.repeat) picks.toggle(book.id, e.currentTarget, e.shiftKey)
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    // Older versions used D and R. Keep those shortcuts for existing readers.
    const key = e.key.toLowerCase()
    if (['w', 's', 'd', 'r'].includes(key)) {
      e.preventDefault()
      if (e.repeat) return
      hide()
      const working = key === 'w' || key === 'd'
      if (picks.active) {
        if (!picks.size) return
        if (working) addBooks('desk', picks.ids, true)
        else picks.collect()
      } else if (working) put('desk', book.id, !onDesk)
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
    const row = target.closest('.row-books')
    const rowIndex = rows.indexOf(row)
    const rowSpines = (index) => [...(rows[index]?.querySelectorAll('.spine') || [])]
    const spines = rowSpines(rowIndex)
    const index = spines.indexOf(target)
    let next
    if (e.key === 'Home') next = spines[0]
    else if (e.key === 'End') next = spines.at(-1)
    else if (e.key === 'ArrowLeft') next = spines[index - 1] || rowSpines(rowIndex - 1).at(-1)
    else if (e.key === 'ArrowRight') next = spines[index + 1] || rowSpines(rowIndex + 1)[0]
    else {
      const neighbour = rowSpines(rowIndex + (e.key === 'ArrowUp' ? -1 : 1))
      const centre = (el) => el.getBoundingClientRect().left + el.offsetWidth / 2
      const x = centre(target)
      const delta = (el) => Math.abs(centre(el) - x)
      next = neighbour.sort((a, b) => delta(a) - delta(b))[0]
    }
    if (next) {
      next.focus({ preventScroll: true })
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }
  return (
    <button
      type="button"
      className={'spine ' + (highlight ? 'found' : '')}
      {...picks.props(book.id)}
      style={{ width: w * zoom, height: h * zoom, paddingRight: gap }}
      aria-label={[book.title, oneLine(book), book.series, note].filter(Boolean).join(' · ')}
      onPointerEnter={reveal}
      onPointerLeave={hide}
      onPointerCancel={hide}
      onFocus={reveal}
      onBlur={hide}
      onClick={(e) => {
        hide()
        open(book, e, undefined, discovery)
      }}
      onKeyDown={shortcut}
      aria-keyshortcuts="Space W S D R Shift+Enter"
      draggable
      onDragStart={(e) => {
        hide()
        e.dataTransfer.setData('application/x-folio-book', book.id)
        e.dataTransfer.effectAllowed = 'copy'
      }}
    >
      <span className="spine-face">
        {Format && (
          <span className="course-tab" data-part={book.course.part} aria-hidden="true">
            <Format />
          </span>
        )}
        <SpineArt book={book} />
        {onDesk && <i className="ribbon" aria-label={t('On Working Shelf')} />}
        <SelectionCheck id={book.id} />
      </span>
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

// Reserve enough space for both the books and their brass label. Only split
// a set if it is too wide for a whole shelf by itself.
function labelledSets(items, zoom, discovery, space = Infinity) {
  return discoverySets(items, discovery).flatMap((set) => {
    const first = set[0]
    const caption =
      discovery === centuryShelf
        ? t(first.scriptures[0]) + ' · ' + set.map((b) => publicationYear(b.year)).join(' / ')
        : first.course.code || first.course.name
    const minWidth = Math.min(space, 185, caption.length * 6.5 + 26)
    return splitRows(set, space - 30, zoom).map((books) => {
      const size = books.reduce((n, book) => n + binding(book).w * zoom + gap, 0)
      return { books, caption, width: Math.max(size + 30, minWidth) }
    })
  })
}

export function Rack({ items, zoom = 1, mark, feature = false, tag, discovery }) {
  const { workspace, inspect } = useLibrary()
  const height = Math.round((feature ? 314 : 318) * zoom)
  const labelled = isGroupedShelf(discovery)
  const spine = (b) => (
    <Spine
      key={b.id}
      book={b}
      zoom={zoom}
      highlight={mark?.has(b.id)}
      onDesk={workspace.desk.includes(b.id)}
      open={inspect}
      discovery={discovery}
    />
  )
  return (
    <div className={'rack ' + (feature ? 'hero-rack' : '')} style={{ height }}>
      <div className={labelled ? 'row-books compared' : 'row-books'}>
        {labelled
          ? labelledSets(items, zoom, discovery).map(({ books, caption, width }) => (
              <div className="labelled-set" key={books[0].id} style={{ width }}>
                {books.map(spine)}
                <span className="plaque" style={{ bottom: -height * 0.114, height: height * 0.078 }}>
                  <span>{caption}</span>
                </span>
              </div>
            ))
          : items.map(spine)}
      </div>
      {tag && !labelled && (
        <div className="plaque">
          <i />
          {tag}
          <i />
        </div>
      )}
    </div>
  )
}
export function fit(items, space, zoom, discovery) {
  if (isGroupedShelf(discovery)) return splitRows(items, space, zoom, discovery)[0] || []
  let used = 0
  const visible = []
  for (const b of items) {
    used += binding(b).w * zoom + gap
    if (used > space && visible.length) break
    visible.push(b)
  }
  return visible
}
export function splitRows(items, space, zoom, discovery) {
  let rows = [],
    left = 0
  const labelled = isGroupedShelf(discovery)
  for (const item of labelled ? labelledSets(items, zoom, discovery, space) : items) {
    const size = labelled ? item.width : binding(item).w * zoom + gap
    if (!rows.length || left < size) {
      rows.push([])
      left = space
    }
    if (labelled) rows.at(-1).push(...item.books)
    else rows.at(-1).push(item)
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
export function Featured({ books, tag = t('From the shelves') }) {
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
