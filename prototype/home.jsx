import { msg } from './languages.js'
import { t, count, qty } from './i18n.js'
// Three ways to start browsing the same library. Open ?variant=A, B or C for comparison.
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, ChevronRight, Plus, Shuffle, BookMarked, ChevronLeft, X, Map } from 'lucide-react'
import { useLibrary, roomIcons, oneLine } from './ui.jsx'
import { rooms } from './catalogue.js'
import { Featured, discoveries, BindingPreview } from './shelves.jsx'
import { Cover } from './bindings.jsx'
import { arrivalsShelf } from './discovery.js'
import { SelectionCheck } from './selection.jsx'

export function Artwork({ art }) {
  return (
    <div
      aria-hidden="true"
      className="room-image"
      style={{ '--col': art % 3, '--row': Math.floor(art / 3) }}
    />
  )
}
function ProjectPreview({ project }) {
  const { lib } = useLibrary()
  const items = project.ids
    .map((id) => lib.byId.get(id))
    .filter(Boolean)
    .slice(0, 9)
  return items.length ? <BindingPreview items={items} zoom={0.38} /> : <BookMarked className="folder-art" />
}
function StudyShelves() {
  const { lib, navigate, workspace, dropProps } = useLibrary()
  if (!workspace.projects.length) return null
  return (
    <section>
      <div className="section-title">
        <h2>{t('Study Shelves')}</h2>
        <div className="hairline" />
      </div>
      <div className="gallery compact study-shelves">
        {workspace.projects.map((p) => (
          <button
            className="room project"
            key={p.id}
            onClick={() => navigate(p.id)}
            style={{ '--tint': p.color }}
            {...(!p.rule && dropProps(p.id))}
          >
            <ProjectPreview project={p} />
            <span className="room-title">{p.name}</span>
            <span className="room-count">
              {p.rule && t('Smart Shelf') + ' · '}
              {count(p.ids.filter((id) => lib.byId.has(id)).length)}
            </span>
            <ArrowRight />
          </button>
        ))}
      </div>
    </section>
  )
}
function LibrarySections({ compact = false }) {
  const { lib, navigate } = useLibrary()
  return (
    <section>
      <div className="section-title">
        <h2>{t('Library sections')}</h2>
        <div className="hairline" />
        <button className="text-btn" onClick={() => navigate('map')}>
          <Map /> {t('Library map')}
        </button>
      </div>
      <div className={'gallery ' + (compact ? 'compact' : '')}>
        {rooms.map((r) => (
          <button className="room" key={r.id} onClick={() => navigate(r.id)}>
            <Artwork art={r.art} />
            <span className="room-title">{t(r.name)}</span>
            <span className="room-count">{count(lib.roomBooks[r.id].length)}</span>
            <ArrowRight />
          </button>
        ))}
      </div>
    </section>
  )
}

function HomeTitle({ shuffle }) {
  const { lib, create, data, navigate, sample } = useLibrary()
  return (
    <div className="home-title heading">
      <div>
        <h1>{sample ? t('Sample library') : t('My library')}</h1>
        <p>
          {count(lib.books.length, 'resource')} <i /> {count(lib.authors.length, 'author')} <i />{' '}
          {count(lib.series.length, 'series')}
          {!!data.arrivals?.length && (
            <button
              className="arrivals-link"
              onClick={() => navigate('all', 'discovery', { focus: arrivalsShelf })}
            >
              {count(data.arrivals.length, 'new arrival')}
            </button>
          )}
        </p>
      </div>
      <div className="controls">
        <button className="text-btn" onClick={() => create()}>
          <Plus />
          {t('New Study Shelf')}
        </button>
        <button className="btn light" onClick={shuffle}>
          <Shuffle />
          {t('Shuffle shelf')}
        </button>
      </div>
    </div>
  )
}
export function BookshelfHome({ books, shuffle }) {
  return (
    <>
      <HomeTitle shuffle={shuffle} />
      <Featured books={books} />
      <StudyShelves />
      <LibrarySections />
    </>
  )
}
export function DirectoryHome({ books, shuffle }) {
  const { lib, navigate } = useLibrary()
  const [room, setRoom] = useState(rooms[0])
  const selected = useMemo(() => books.filter((b) => b.rooms.includes(room.id)), [books, room])
  return (
    <>
      <HomeTitle shuffle={shuffle} />
      <div className="directory">
        <div className="directory-list">
          <h2>{t('Library sections')}</h2>
          {rooms.map((r, i) => {
            const Icon = roomIcons[i]
            return (
              <button className={r === room ? 'chosen' : ''} key={r.id} onClick={() => setRoom(r)}>
                <Icon />
                {t(r.name)}
                <span>{lib.roomBooks[r.id].length}</span>
              </button>
            )
          })}
        </div>
        <div>
          <div className="directory-hero">
            <Artwork art={room.art} />
            <h1>{t(room.name)}</h1>
            <button className="btn" onClick={() => navigate(room.id)}>
              {t('Browse section')} <ArrowRight />
            </button>
          </div>
          {selected.length > 0 ? (
            <Featured books={selected} tag={t('In this section')} />
          ) : (
            <p>{t('No matching resources')}</p>
          )}
        </div>
      </div>
      <StudyShelves />
    </>
  )
}
export function ReadingTableHome({ books, shuffle }) {
  const { inspect, picks } = useLibrary()
  const top = books[0]
  return (
    <>
      <HomeTitle shuffle={shuffle} />
      <div className="table-layout">
        <div className="spotlight">
          <button className="spot-book" {...picks.props(top.id)} onClick={(e) => inspect(top, e)}>
            <Cover book={top} />
            <SelectionCheck id={top.id} />
          </button>
          <div>
            <span className="eyebrow">{t('In focus')}</span>
            <h2>{top.title}</h2>
            <p>{oneLine(top)}</p>
            <button className="btn light" {...picks.props(top.id)} onClick={(e) => inspect(top, e)}>
              {picks.active
                ? picks.ids.has(top.id)
                  ? t('Deselect book')
                  : t('Select book')
                : t('Inspect book')}{' '}
              <ArrowRight />
            </button>
          </div>
        </div>
        <div className="suggestions">
          {books.slice(1, 5).map((b) => (
            <button key={b.id} {...picks.props(b.id)} onClick={(e) => inspect(b, e)}>
              <Cover book={b} />
              <span>
                <strong>{b.title}</strong>
                <small>{oneLine(b)}</small>
              </span>
              {picks.active ? <SelectionCheck id={b.id} /> : <ChevronRight />}
            </button>
          ))}
        </div>
      </div>
      <StudyShelves />
      <LibrarySections compact />
    </>
  )
}
export const variants = {
  A: [msg('Bookshelf'), BookshelfHome],
  B: [msg('Section directory'), DirectoryHome],
  C: [msg('Reading table'), ReadingTableHome],
}
export function Home() {
  const { lib, seed, setSeed, variant, compareMode, setDesign, picks } = useLibrary()
  const comparing = compareMode && !picks.active
  const books = useMemo(() => discoveries(lib, seed), [lib, seed])
  const [label, Variant] = variants[variant]
  function cycle(by) {
    setDesign(Object.keys(variants)[(Object.keys(variants).indexOf(variant) + by + 3) % 3], true)
  }
  useEffect(() => {
    if (!comparing) return
    const handle = (e) => {
      if (
        document.querySelector('dialog[open]') ||
        e.target.closest('input,select,textarea,.spine,[contenteditable]')
      )
        return
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        cycle(e.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  return (
    <div className="home">
      <Variant books={books} shuffle={() => setSeed((s) => s + 1)} />
      {comparing && (
        <div className="compare-bar">
          <button onClick={() => cycle(-1)} aria-label={t('Previous layout')}>
            <ChevronLeft />
          </button>
          <span>
            {variant} · {t(label)}
          </span>
          <button onClick={() => cycle(1)} aria-label={t('Next layout')}>
            <ChevronRight />
          </button>
          <button aria-label={t('Keep this layout')} onClick={() => setDesign(variant, false)}>
            <X />
          </button>
        </div>
      )}
    </div>
  )
}
