import { t, qty } from './i18n.js'
import { useRef, useState } from 'react'
import { BookPlus, Check, ChevronUp, ListChecks, X } from 'lucide-react'
import { useLibrary } from './ui.jsx'

// null means normal browsing. An empty Set means the reader has entered
// selection mode but hasn't chosen a book yet. Neither goes into a backup.
export function useBookSelection(nav, setDialog, notify) {
  const [ids, setIds] = useState(null)
  const page = useRef(null)
  const anchor = useRef(null)
  const active = ids !== null
  const size = ids?.size || 0

  function reset(selecting = false) {
    anchor.current = null
    setIds(selecting ? new Set() : null)
  }

  function toggle(id, target, extend = false) {
    const next = new Set(ids)
    const area = target?.closest('.shelves, .wider, .reading-list, .home')
    const books = [...(area?.querySelectorAll('button[data-book]') || [])]
    const end = books.indexOf(target)
    const start = anchor.current?.index
    // React may reuse a book button when a resize, filter or page change moves
    // it elsewhere. Only extend a range from the same book in the same position.
    if (
      extend &&
      end >= 0 &&
      start !== end &&
      anchor.current?.nav === nav &&
      books[start] === anchor.current.target &&
      books[start].dataset.book === anchor.current.id
    ) {
      for (const book of books.slice(Math.min(start, end), Math.max(start, end) + 1))
        next.add(book.dataset.book)
      setIds(next)
      return
    }
    if (next.has(id)) next.delete(id)
    else next.add(id)
    anchor.current = next.has(id) && end >= 0 ? { target, id, nav, index: end } : null
    setIds(next)
  }

  function selectPage() {
    const targets = nav.context
      ? page.current.querySelectorAll('.shelves .spine.found')
      : page.current.querySelectorAll('.shelves .spine, .home button[data-book]')
    if (!targets.length) return notify(t('No books to select on this page.'))
    const next = new Set(ids)
    for (const book of targets) next.add(book.dataset.book)
    anchor.current = null
    setIds(next)
  }

  function collect() {
    if (size) setDialog({ type: 'collect', ids: [...ids], name: '', picked: true })
  }

  function props(id) {
    return { 'data-book': id, 'aria-pressed': ids?.has(id) }
  }

  return { active, ids, size, page, toggle, reset, selectPage, collect, props }
}

export function SelectBooks() {
  const { picks, nav } = useLibrary()
  if (!picks.active && ['map', 'spines'].includes(nav.place)) return null
  return (
    <button
      className="btn light select-books"
      aria-label={t('Select books')}
      aria-pressed={picks.active}
      title={picks.active ? t('Cancel selection (Esc)') : t('Select books or Ctrl-click a spine (⌘ on Mac)')}
      onClick={() => picks.reset(!picks.active)}
    >
      <ListChecks />
      <span>{t('Select books')}</span>
    </button>
  )
}

export function SelectionBar() {
  const { picks, nav, setDialog } = useLibrary()
  if (!picks.active) return null
  return (
    <section className="selection-bar" aria-label={t('Book selection')}>
      <div className="selection-summary">
        <button
          className="review-picks"
          aria-label={t('Review selection')}
          title={t('Review selected books')}
          onClick={() => setDialog({ type: 'selection' })}
          disabled={!picks.size}
        >
          <span aria-live="polite" aria-atomic="true">
            {picks.size ? t('{n} selected', { n: qty(picks.size) }) : t('Click books to select')}
          </span>
          {!!picks.size && <ChevronUp />}
        </button>
        <small>{t('Shift-click to select a range')}</small>
      </div>
      {!['map', 'spines'].includes(nav.place) && (
        <button className="selection-link" onClick={picks.selectPage}>
          {nav.context ? t('Select page matches') : t('Select page')}
        </button>
      )}
      {!!picks.size && (
        <button className="selection-link" onClick={() => picks.reset(true)}>
          {t('Clear')}
        </button>
      )}
      <button className="btn pick-destination" onClick={picks.collect} disabled={!picks.size}>
        <BookPlus /> {t('Add to shelf')}
      </button>
      <button
        className="icon-btn"
        aria-label={t('Cancel selection')}
        title={t('Cancel selection (Esc)')}
        onClick={() => picks.reset()}
      >
        <X />
      </button>
    </section>
  )
}

export function SelectionCheck({ id }) {
  const { picks } = useLibrary()
  if (!picks.active) return null
  return (
    <span className="pick-check" aria-hidden="true">
      {picks.ids.has(id) && <Check />}
    </span>
  )
}
