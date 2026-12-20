import { useEffect, useRef, useState, createContext, useContext } from 'react'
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
import { authorName, qty, topicLabel } from './catalogue.js'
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
export const colors = ['#426857', '#9b613f', '#5a6586', '#944c43', '#827443', '#76536a']
export const oneLine = (book) =>
  [book.authors.slice(0, 2).map(authorName).join(' & '), book.year].filter(Boolean).join(' · ')
export const display = (facet, value) =>
  facet === 'authors' ? authorName(value) : facet === 'subjects' ? topicLabel(value) : value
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
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-content">
        <div className="modal-bar">
          {onBack ? (
            <button className="text-btn" onClick={onBack}>
              <ChevronLeft /> Back
            </button>
          ) : (
            <span />
          )}
          <button className="icon-btn" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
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
      <button className="icon-btn" aria-label="Previous page" disabled={!page} onClick={() => move(page - 1)}>
        <ChevronLeft />
      </button>
      <label>
        <select aria-label="Page" value={page} onChange={(e) => move(Number(e.target.value))}>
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
        aria-label="Next page"
        disabled={page + 1 >= total}
        onClick={() => move(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
}
export function Picker({ label, options, current = '', pick, facet, quiet = false }) {
  const [open, setOpen] = useState(false),
    [q, setQ] = useState('')
  const ref = useRef()
  const [alignRight, setAlignRight] = useState(false)
  useEffect(() => {
    if (!open) return
    const end = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', end)
    return () => document.removeEventListener('pointerdown', end)
  }, [open])
  const items = options.filter(([v]) => !q || display(facet, v).toLowerCase().includes(q.toLowerCase()))
  function choose(v) {
    pick(v)
    setOpen(false)
  }
  return (
    <div
      ref={ref}
      className={'picker ' + (quiet ? 'quiet' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          setOpen(false)
        }
      }}
    >
      <button
        aria-expanded={open}
        className={'btn light ' + (current ? 'applied' : '')}
        onClick={() => {
          setQ('')
          setAlignRight(ref.current.getBoundingClientRect().left + 365 > window.innerWidth)
          setOpen(!open)
        }}
      >
        <span>{current ? display(facet, current) : label}</span>
        <ChevronDown />
      </button>
      {open && (
        <div className={'menu ' + (alignRight ? 'align-right' : '')}>
          {options.length > 8 && (
            <label className="small-search">
              <Search />
              <input
                autoFocus
                placeholder={'Find ' + label.toLowerCase() + '…'}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
          )}
          <div className="menu-scroll">
            <button onClick={() => choose('')}>
              {label}
              {!current && <Check />}
            </button>
            {items.map(([opt, n]) => (
              <button key={opt} onClick={() => choose(opt)}>
                <span>{display(facet, opt)}</span>
                {opt === current ? <Check /> : <small>{qty(n)}</small>}
              </button>
            ))}
            {!items.length && <p>No matches</p>}
          </div>
        </div>
      )}
    </div>
  )
}
