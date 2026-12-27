import { t, qty, inlineLabel, periodLabel } from './i18n.js'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, createContext, useContext } from 'react'
import {
  Sparkles,
  BookOpen,
  BookMarked,
  BookOpenText,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Church,
  Compass,
  Cross,
  Globe2,
  Landmark,
  Languages,
  Layers3,
  LibraryBig,
  MonitorPlay,
  Search,
  Tags,
  Users,
  X,
  BookHeart,
  ScrollText,
  BookCopy,
} from 'lucide-react'
import { standalone, authorName, fold, topicLabel } from './catalogue.js'
import { discoverySections, discoveryInfo } from './discovery.js'
export const Context = createContext(null)
export const useLibrary = () => useContext(Context)
export const views = {
  all: LibraryBig,
  discovery: Sparkles,
  scriptures: BookOpen,
  subjects: Tags,
  themes: Compass,
  type: Layers3,
  series: BookCopy,
  authors: Users,
  publishers: Building2,
  tags: BookMarked,
  period: Landmark,
}
export const roomIcons = [
  BookOpenText,
  ScrollText,
  Cross,
  Languages,
  Landmark,
  Church,
  BookHeart,
  Globe2,
  MonitorPlay,
]
export const oneLine = (book) =>
  [book.authors.slice(0, 2).map(authorName).join(' & '), book.year].filter(Boolean).join(' · ')
export function display(facet, value) {
  if (facet === 'authors') return authorName(value)
  if (facet === 'subjects') return topicLabel(value)
  if (facet === 'period') return periodLabel(value)
  if (['themes', 'scriptures', 'discovery'].includes(facet)) return t(value)
  if ((facet === 'series' && value === standalone) || (facet === 'type' && value === 'Other')) return t(value)
  return value
}
// Rich messages can move links or emphasis into any order without using HTML.
export const rich = (message, slots) =>
  t(message)
    .split(/\{(\w+)\}/g)
    .map((part, i) => (i % 2 ? <Fragment key={i}>{slots[part]}</Fragment> : part))
export function Mark() {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 44 44"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M22 37Q16 33 3 34V14l4 1M22 37q6-4 19-3V14l-4 1M22 34V17Q15 11 7 11V30Q16 30 22 34Q28 30 37 30V11Q29 11 22 17" />
      <path d="M22 13Q21 8 17 8Q21 8 22 2Q23 8 27 8Q23 8 22 13Z" fill="currentColor" strokeWidth=".8" />
      <path d="M13 6l2 2M31 6l-2 2M13 38q6 0 9 2q3-2 9-2" />
    </svg>
  )
}

export function Modal({ children, close, label, panel = '', onBack }) {
  const ref = useRef()
  const library = useLibrary()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    dialog
      .querySelector('input:not([type=hidden]):not([type=file]):not([type=checkbox])')
      ?.focus({ preventScroll: true })
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      className={'modal ' + panel}
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        if (!library?.replacing) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !library?.replacing) close()
      }}
    >
      <div className="modal-content">
        <div className="modal-bar">
          {onBack ? (
            <button className="text-btn" onClick={onBack}>
              <ChevronLeft /> {t('Back')}
            </button>
          ) : (
            <span />
          )}
          <button className="icon-btn" disabled={library?.replacing} onClick={close} aria-label={t('Close')}>
            <X />
          </button>
        </div>
        {library?.serverNotice}
        {children}
      </div>
    </dialog>
  )
}
export function Empty({ icon: Icon = LibraryBig, title, children, action }) {
  return (
    <div className="empty">
      <Icon />
      <h2>{title}</h2>
      <div>{children}</div>
      {action}
    </div>
  )
}

export function PageNav({ page, total, move }) {
  if (total < 2) return null
  return (
    <div className="pager">
      <button
        className="icon-btn"
        aria-label={t('Previous page')}
        disabled={!page}
        onClick={() => move(page - 1)}
      >
        <ChevronLeft />
      </button>
      <label>
        <select aria-label={t('Page')} value={page} onChange={(e) => move(Number(e.target.value))}>
          {Array.from({ length: total }, (_, i) => (
            <option key={i} value={i}>
              {qty(i + 1)}
            </option>
          ))}
        </select>{' '}
        / {qty(total)}
      </label>
      <button
        className="icon-btn"
        aria-label={t('Next page')}
        disabled={page + 1 >= total}
        onClick={() => move(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
}
function discoveryOptions(options, query) {
  const counts = new Map(options)
  const words = fold(query).split(' ')
  return discoverySections.flatMap(([heading, labels]) => {
    const matches = labels.filter((label) => {
      if (!counts.has(label)) return false
      const text = fold([heading, label, t(heading), t(label), t(discoveryInfo[label])].join(' '))
      return words.every((word) => text.includes(word))
    })
    return matches.map((label, index) => [label, counts.get(label), index === 0 ? heading : null])
  })
}

export function Picker({ label, options, current = '', pick, facet, inline = false }) {
  const [open, setOpen] = useState(false),
    [q, setQ] = useState('')
  const ref = useRef()
  const trigger = useRef()
  const menu = useRef()
  const discovery = facet === 'discovery'
  const [alignRight, setAlignRight] = useState(false)
  useLayoutEffect(() => {
    if (!open || !discovery) return
    function position() {
      const anchor = trigger.current.getBoundingClientRect()
      const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0
      const above = anchor.top - top - 18
      const below = innerHeight - anchor.bottom - 18
      const upward = below < 235 && above > below
      menu.current.classList.toggle('above', upward)
      menu.current.style.maxHeight = Math.max(175, upward ? above : below) + 'px'
      setAlignRight(anchor.left + 373 > innerWidth)
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position)
    }
  }, [open, discovery])
  useEffect(() => {
    if (!open) return
    const end = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', end)
    document.addEventListener('focusin', end)
    return () => {
      document.removeEventListener('pointerdown', end)
      document.removeEventListener('focusin', end)
    }
  }, [open])
  const items = !open
    ? []
    : discovery
      ? discoveryOptions(options, q)
      : options.filter(([v]) => !q || display(facet, v).toLowerCase().includes(q.toLowerCase()))
  function choose(v) {
    pick(v)
    setOpen(false)
    trigger.current.focus({ preventScroll: true })
  }
  return (
    <div
      ref={ref}
      className={'picker ' + (inline ? 'inline-picker' : '')}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          setOpen(false)
          trigger.current.focus({ preventScroll: true })
        } else if (open && (discovery || inline)) {
          const choices = [...ref.current.querySelectorAll('.menu-scroll button')]
          const index = choices.indexOf(e.target)
          if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
            e.preventDefault()
            if (q && items.length) choose(items[0][0])
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const next =
              e.key === 'ArrowDown' ? choices[index + 1] || choices[0] : choices[index - 1] || choices.at(-1)
            next?.focus()
          }
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-label={inline ? label + (current ? ' · ' + display(facet, current) : '') : undefined}
        aria-expanded={open}
        className={'btn light ' + (current ? 'applied' : '')}
        onClick={() => {
          setQ('')
          setAlignRight(
            ref.current.getBoundingClientRect().left + (discovery ? 393 : 365) > window.innerWidth
          )
          setOpen(!open)
        }}
      >
        <span>
          {current
            ? display(facet, current)
            : inline
              ? t('Choose {field}…', { field: inlineLabel(label) })
              : label}
        </span>
        <ChevronDown />
      </button>
      {open && (
        <div
          ref={menu}
          className={'menu ' + (alignRight ? 'align-right ' : '') + (discovery ? 'discovery-menu' : '')}
        >
          {(options.length > 8 || discovery) && (
            <label className="small-search">
              <Search />
              <input
                autoFocus
                aria-label={
                  discovery ? t('Find a discovery') : t('Find {field}', { field: inlineLabel(label) })
                }
                placeholder={
                  discovery
                    ? t('Search {n} discoveries…', { n: qty(options.length) })
                    : t('Find {field}', { field: inlineLabel(label) }) + '…'
                }
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
          )}
          <div className="menu-scroll">
            {!inline && (!discovery || !q) && (
              <button type="button" onClick={() => choose('')}>
                {label}
                {!current && <Check />}
              </button>
            )}
            {items.map(([opt, n, heading]) => (
              <Fragment key={opt}>
                {heading && <h4>{t(heading)}</h4>}
                <button
                  type="button"
                  onClick={() => choose(opt)}
                  title={discovery ? t(discoveryInfo[opt]) : undefined}
                >
                  <span>{display(facet, opt)}</span>
                  {opt === current ? <Check /> : <small>{qty(n)}</small>}
                </button>
              </Fragment>
            ))}
            {!items.length && <p>{t('No matches')}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
