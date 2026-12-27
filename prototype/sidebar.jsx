import { t, qty } from './i18n.js'
import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, ListFilter, Map, Plus, RefreshCw, Settings2, Upload } from 'lucide-react'
import { groupNames, rooms } from './catalogue.js'
import { Artwork } from './home.jsx'
import { Mark, useLibrary, views } from './ui.jsx'
import { LanguagePicker } from './appearance.jsx'
import './sidebar.css'

const browseGroups = ['scriptures', 'subjects', 'themes', 'type', 'series', 'authors']

// The panel stays beside its volume even when a long list of Study Shelves
// scrolls inside the sidebar. Keep it next to the button in the tab order.
function Volume({ number, label, current, onClick, children }) {
  const [open, setOpen] = useState(false)
  const item = useRef(null)
  const button = useRef(null)
  const panel = useRef(null)
  const id = 'volume-' + number

  useLayoutEffect(() => {
    if (!open) return
    const list = panel.current
    const nav = item.current.closest('nav')
    function position() {
      const anchor = button.current.getBoundingClientRect()
      const bounds = nav.getBoundingClientRect()
      if (anchor.bottom < bounds.top || anchor.top > bounds.bottom) return setOpen(false)
      list.style.top = Math.max(10, Math.min(anchor.top - 6, innerHeight - list.offsetHeight - 10)) + 'px'
    }
    function outside(event) {
      if (!item.current.contains(event.target)) setOpen(false)
    }
    position()
    const selected = list.querySelector('[aria-current="page"]') || list.querySelector('button')
    selected.focus({ preventScroll: true })
    selected.scrollIntoView({ block: 'nearest' })
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    nav.addEventListener('scroll', position)
    window.addEventListener('resize', position)
    window.addEventListener('popstate', close)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      nav.removeEventListener('scroll', position)
      window.removeEventListener('resize', position)
      window.removeEventListener('popstate', close)
    }
  }, [open])

  function close() {
    setOpen(false)
    button.current.focus({ preventScroll: true })
  }

  function keys(event) {
    if (!children || event.altKey || event.metaKey || event.ctrlKey) return
    const key = event.key
    if (!open) {
      if (key !== 'ArrowRight' && key !== 'ArrowDown') return
      setOpen(true)
    } else if (key === 'Escape' || key === 'ArrowLeft') {
      close()
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
      const choices = [...panel.current.querySelectorAll('button')]
      const index = choices.indexOf(event.target)
      if (key === 'Home') choices[0].focus()
      else if (key === 'End') choices.at(-1).focus()
      else if (key === 'ArrowUp') (choices[index - 1] || choices.at(-1)).focus()
      else (choices[index + 1] || choices[0]).focus()
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <li ref={item} onKeyDown={keys}>
      <button
        ref={button}
        id={id}
        className="volume"
        aria-current={current ? (children ? 'true' : 'page') : undefined}
        aria-expanded={children ? open : undefined}
        aria-controls={open ? id + '-choices' : undefined}
        onClick={children ? () => setOpen(!open) : onClick}
      >
        <span className="binding">
          <span aria-hidden="true">{number}</span>
          {label}
          {children && <ChevronRight />}
        </span>
      </button>
      {open && (
        <div
          ref={panel}
          className="volume-menu"
          role="group"
          tabIndex={-1}
          aria-labelledby={id}
          id={id + '-choices'}
          onClick={(event) => {
            if (event.target.closest('button')) close()
          }}
        >
          <h3>{label}</h3>
          {children}
        </div>
      )}
    </li>
  )
}

export function SideNav() {
  const { lib, workspace, nav, navigate, create, setDialog, dropProps, sample, exitSample } = useLibrary()
  const activeGroup = nav.place === 'all' && nav.group
  return (
    <aside className="sidebar" id="sidebar">
      <button className="brand" onClick={() => navigate('home')} aria-label={t('Folio home')}>
        <Mark />
        Folio
      </button>
      <nav aria-label={t('Library')}>
        <ol className="volumes">
          <Volume
            number="I"
            label={t('Overview')}
            current={nav.place === 'home'}
            onClick={() => navigate('home')}
          />
          <Volume
            number="II"
            label={t('All books')}
            current={activeGroup === 'all'}
            onClick={() => navigate('all')}
          />
          <Volume
            number="III"
            label={t('Discover')}
            current={activeGroup === 'discovery'}
            onClick={() => navigate('all', 'discovery')}
          />
          <Volume number="IV" label={t('Library sections')} current={rooms.some((r) => r.id === nav.place)}>
            {rooms.map((room) => (
              <button
                key={room.id}
                aria-current={nav.place === room.id ? 'page' : undefined}
                onClick={() => navigate(room.id)}
              >
                <span className="section-thumb" aria-hidden="true">
                  <Artwork art={room.art} />
                </span>
                {t(room.name)}
                <small>{qty(lib.roomBooks[room.id].length)}</small>
              </button>
            ))}
          </Volume>
          <Volume
            number="V"
            label={t('Browse by')}
            current={browseGroups.includes(activeGroup) || nav.place === 'map'}
          >
            {browseGroups.map((group) => {
              const Icon = views[group]
              return (
                <button
                  key={group}
                  aria-current={activeGroup === group ? 'page' : undefined}
                  onClick={() => navigate('all', group)}
                >
                  <Icon />
                  {t(groupNames[group])}
                </button>
              )
            })}
            <button aria-current={nav.place === 'map' ? 'page' : undefined} onClick={() => navigate('map')}>
              <Map />
              {t('Library map')}
            </button>
          </Volume>
          <Volume
            number="VI"
            label={t('Spine guide')}
            current={nav.place === 'spines'}
            onClick={() => navigate('spines')}
          />
        </ol>
        <div className="bindery-rule" aria-hidden="true">
          <svg viewBox="0 0 62 12" stroke="currentColor" fill="none">
            <path d="M0 6H62M16 6Q6-2 5 4Q4 8 11 6M46 6Q56-2 57 4Q58 8 51 6M23 6Q12 15 12 9Q12 5 17 6M39 6Q50 15 50 9Q50 5 45 6" />
            <path d="M31 0 37 6 31 12 25 6Z" fill="currentColor" />
          </svg>
        </div>
        <div className="shelf-heading">
          <h2>{t('Study Shelves')}</h2>
          {!!workspace.projects.length && (
            <button
              title={t('Create a Study Shelf')}
              aria-label={t('Create a Study Shelf')}
              onClick={() => create()}
            >
              <Plus />
            </button>
          )}
        </div>
        {workspace.projects.map((p) => (
          <button
            key={p.id}
            className="shelf-link"
            title={p.rule ? p.name + ' · ' + t('Smart Shelf') : p.name}
            aria-current={nav.place === p.id ? 'page' : undefined}
            onClick={() => navigate(p.id)}
            {...(!p.rule && dropProps(p.id))}
          >
            {p.rule ? (
              <ListFilter className="smart-icon" aria-label={t('Smart Shelf')} style={{ '--tag': p.color }} />
            ) : (
              <i style={{ '--tag': p.color }} />
            )}
            <span>{p.name}</span>
            <small>{qty(p.ids.filter((id) => lib.byId.has(id)).length)}</small>
          </button>
        ))}
        {!workspace.projects.length && (
          <button className="shelf-link" onClick={() => create()}>
            <Plus />
            {t('New Study Shelf')}
          </button>
        )}
      </nav>
      <footer>
        {sample && <LanguagePicker compact />}
        {!sample && (
          <button className="refresh-spines" onClick={() => setDialog({ type: 'refresh' })}>
            <RefreshCw />
            {t('Refresh Spines')}
          </button>
        )}
        <button onClick={sample ? exitSample : () => setDialog({ type: 'import' })}>
          <Upload />
          {sample ? t('Use my library') : t('Import library')}
        </button>
        {!sample && (
          <button onClick={() => setDialog({ type: 'settings' })}>
            <Settings2 />
            {t('Settings')}
          </button>
        )}
      </footer>
    </aside>
  )
}
