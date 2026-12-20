import { useMemo, useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  Sparkles,
  LibraryBig,
  Library as ShelfIcon,
  Palette,
  Plus,
  Settings2,
  Upload,
  LayoutGrid,
  ChevronDown,
  Search,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Check,
} from 'lucide-react'
import { catalogue, groupNames, qty, rooms } from './catalogue.js'
import { useBrowsing } from './navigation.js'
import { profile, startup, getArtwork, spineURLs, storeSpine, restoreSetup } from './imports.js'
import { Mark, Context, useLibrary, views, roomIcons } from './ui.jsx'
import { SpinePhotos, BindingChoices } from './bindings.jsx'
import { Home, variants } from './home.jsx'
import { SpineTooltips } from './shelves.jsx'
import { Browse } from './browse.jsx'
import { links } from './details.jsx'
import { Dialogs, Importer } from './dialogs.jsx'
import './style.css'
import './room-art.css'
import { Guide } from './spines/Guide.jsx'

function SideNav() {
  const { lib, workspace, nav, navigate, create, setDialog, dropProps } = useLibrary()
  const [list, setList] = useState(false)
  const activeRoom = rooms.some((r) => r.id === nav.place)
  const active = (place, group = 'all') => (nav.place === place && nav.group === group ? 'active' : '')
  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => navigate('home')} aria-label="Folio home">
        <Mark />
        <span>Folio</span>
      </button>
      <nav>
        <button className={active('home')} onClick={() => navigate('home')}>
          <House />
          Overview
        </button>
        <button className={active('all')} onClick={() => navigate('all')}>
          <LibraryBig />
          All books<small>{qty(lib.books.length)}</small>
        </button>
        <button className={active('all', 'discovery')} onClick={() => navigate('all', 'discovery')}>
          <Sparkles />
          Discover
        </button>
        <button className={activeRoom ? 'active' : ''} onClick={() => setList(!list)} aria-expanded={list}>
          <LayoutGrid />
          Library sections
          <ChevronDown className={list ? 'up' : ''} />
        </button>
        {list && (
          <div className="room-nav">
            {rooms.map((r, i) => {
              const Icon = roomIcons[i]
              return (
                <button
                  className={nav.place === r.id ? 'selected' : ''}
                  key={r.id}
                  onClick={() => navigate(r.id)}
                >
                  <Icon />
                  {r.name}
                </button>
              )
            })}
          </div>
        )}
        <h4>Browse by</h4>
        {['scriptures', 'subjects', 'themes', 'type', 'series', 'authors'].map((group) => {
          const Icon = views[group]
          return (
            <button key={group} className={active('all', group)} onClick={() => navigate('all', group)}>
              <Icon />
              {groupNames[group]}
            </button>
          )
        })}
        <h4>
          Study Shelves
          <button title="Create a Study Shelf" aria-label="Create a Study Shelf" onClick={() => create()}>
            <Plus />
          </button>
        </h4>
        {workspace.projects.map((p) => (
          <button
            key={p.id}
            className={nav.place === p.id ? 'active custom' : 'custom'}
            onClick={() => navigate(p.id)}
            {...dropProps(p.id)}
          >
            <i style={{ background: p.color }} />
            <span>{p.name}</span>
            <small>{p.ids.filter((id) => lib.byId.has(id)).length}</small>
          </button>
        ))}
        <button className="new-room" onClick={() => create()}>
          <Plus />
          New Study Shelf
        </button>
      </nav>
      <footer>
        <button className={active('spines')} onClick={() => navigate('spines')}>
          <Palette />
          Spine guide
        </button>
        <button onClick={() => setDialog({ type: 'settings' })}>
          <Settings2 />
          Settings
        </button>
      </footer>
    </aside>
  )
}

function Topbar({ searchRef, search, collapse, setCollapse }) {
  const { lib, nav, workspace, clearQuery, setDialog, navigate, dropProps } = useLibrary()
  return (
    <header className="topbar">
      <button
        className="icon-btn sidebar-toggle"
        aria-label={collapse ? 'Show sidebar' : 'Hide sidebar'}
        title="Toggle sidebar"
        onClick={() => setCollapse(!collapse)}
      >
        {collapse ? <PanelLeftOpen /> : <PanelLeftClose />}
      </button>
      <label className="search">
        <Search />
        <input
          aria-label="Search entire library"
          ref={searchRef}
          spellCheck={false}
          placeholder="Search books, authors, subjects…"
          value={nav.q}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              clearQuery()
              e.target.blur()
            }
            if (e.key === 'Enter') e.target.blur()
          }}
        />
        {nav.q ? (
          <button className="icon-btn" aria-label="Clear search" onClick={clearQuery}>
            <X />
          </button>
        ) : (
          <kbd>Ctrl K</kbd>
        )}
      </label>
      <span className="spacer" />
      <button className="text-btn import-btn" onClick={() => setDialog({ type: 'import' })}>
        <Upload />
        Import library
      </button>
      <button className="btn desk-btn" onClick={() => navigate('desk')} {...dropProps('desk')}>
        <ShelfIcon />
        Working Shelf<span>{workspace.desk.filter((id) => lib.byId.has(id)).length}</span>
      </button>
    </header>
  )
}
// Keep existing data and backups readable. desk stores the Working Shelf, projects the Study Shelves.
const defaults = { styles: {}, desk: [], projects: [], zoom: 0.9, covers: false, target: 'web', layout: 'A' }
function loadSpace() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(profile) || '{}') }
  } catch {
    return defaults
  }
}
function Library({ initial }) {
  const [data, setData] = useState(initial)
  const lib = useMemo(() => catalogue(data.records), [data])
  const [workspace, setWorkspace] = useState(loadSpace)
  const [warning, setWarning] = useState(initial.warning)
  const browsing = useBrowsing(lib, workspace.projects)
  const { nav, dialog, navigate, search, clearQuery, setDialog } = browsing
  const [photos, setPhotos] = useState(() => new Map())
  useEffect(() => {
    getArtwork()
      .then((rows) => setPhotos(spineURLs(rows)))
      .catch(() => setWarning('Local artwork is unavailable. Check browser storage permissions.'))
  }, [])
  async function changeSpine(id, file) {
    await storeSpine(id, file)
    const next = new Map(photos)
    if (next.has(id)) URL.revokeObjectURL(next.get(id))
    if (file) next.set(id, URL.createObjectURL(file))
    else next.delete(id)
    setPhotos(next)
  }
  const [seed, setSeed] = useState(0)
  const [toast, setToast] = useState('')
  const [collapse, setCollapse] = useState(false)
  const [comparison, setComparison] = useState(() => new URLSearchParams(location.search).get('variant'))
  const searchRef = useRef(),
    timer = useRef()
  const variant = Object.hasOwn(variants, comparison) ? comparison : workspace.layout
  function notify(msg) {
    setToast(msg)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 2600)
  }
  function modify(change) {
    const next = { ...workspace, ...change }
    setWorkspace(next)
    try {
      localStorage.setItem(profile, JSON.stringify(next))
    } catch {
      setWarning('Workspace changes are available only in this tab. Check browser storage.')
    }
  }
  function compareLayout(id) {
    const url = new URL(location.href)
    if (id) url.searchParams.set('variant', id)
    else url.searchParams.delete('variant')
    try {
      history.replaceState(history.state, '', url)
    } catch {
      /* Some browsers restrict changes to file URLs. */
    }
    setComparison(id)
  }
  function setDesign(id, active) {
    if (!active) modify({ layout: id })
    compareLayout(active ? id : null)
    if (nav.place !== 'home') navigate('home')
    setDialog(null)
  }
  function create(ids = [], from) {
    setDialog({ type: 'room', ids, from })
  }
  function editProject(room) {
    setDialog({ type: 'room', room })
  }
  function inspect(book, event, from) {
    if (event?.shiftKey) {
      const urls = links(book)
      if (workspace.target === 'web') window.open(urls.web, '_blank', 'noopener,noreferrer')
      else location.href = urls.desktop
      return
    }
    setDialog({ type: 'book', id: book.id, from })
  }
  function put(place, id, add) {
    const project = workspace.projects.find((p) => p.id === place)
    if (!lib.byId.has(id) || (!project && place !== 'desk')) return
    const ids = project ? project.ids : workspace.desk
    const name = project ? '“' + project.name + '”' : 'your Working Shelf'
    if (add && ids.includes(id)) {
      notify('Already on ' + name)
      return
    }
    const updated = add ? [...ids, id] : ids.filter((v) => v !== id)
    modify(
      project
        ? { projects: workspace.projects.map((p) => (p === project ? { ...p, ids: updated } : p)) }
        : { desk: updated }
    )
    notify((add ? 'Added to ' : 'Removed from ') + name)
  }
  function dropProps(place) {
    return {
      onDragOver(e) {
        if (e.dataTransfer.types.includes('application/x-folio-book')) {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
          e.currentTarget.classList.add('drop-target')
        }
      },
      onDragLeave: (e) => e.currentTarget.classList.remove('drop-target'),
      onDrop(e) {
        e.preventDefault()
        e.currentTarget.classList.remove('drop-target')
        put(place, e.dataTransfer.getData('application/x-folio-book'), true)
      },
    }
  }
  function replace(data) {
    setData(data)
    setWarning(data.warning || '')
    setSeed(0)
    navigate('home')
  }
  async function restore(backup) {
    await restoreSetup(backup)
    for (const url of photos.values()) URL.revokeObjectURL(url)
    setPhotos(spineURLs(backup.artwork))
    setWorkspace(backup.workspace)
    if (comparison) compareLayout(null)
    replace(backup.library)
    notify('Backup restored')
  }
  useEffect(() => {
    function handle(e) {
      if (dialog) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      }
      if (e.key === 'Escape' && !e.target.closest('input,textarea,select,.picker')) clearQuery()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  const ctx = {
    data,
    workspace,
    photos,
    changeSpine,
    lib,
    notify,
    modify,
    ...browsing,
    inspect,
    put,
    dropProps,
    create,
    editProject,
    seed,
    setSeed,
    replace,
    restore,
    variant,
    compareMode: !!comparison,
    setDesign,
  }
  return (
    <Context.Provider value={ctx}>
      <SpinePhotos.Provider value={photos}>
        <BindingChoices.Provider value={workspace.styles}>
          {lib.books.length ? (
            <div className={'app ' + (collapse ? 'collapsed' : '')}>
              {!collapse && <SideNav />}
              <main>
                <Topbar {...{ searchRef, search, collapse, setCollapse }} />
                {warning && <div className="warning">{warning}</div>}
                <SpineTooltips>
                  <div className="page">
                    {nav.place === 'home' ? (
                      <Home />
                    ) : nav.place === 'spines' ? (
                      <Guide library={ctx} />
                    ) : (
                      <Browse key={nav.place} />
                    )}
                  </div>
                </SpineTooltips>
              </main>
              <Dialogs />
            </div>
          ) : nav.place === 'spines' ? (
            <main>
              <Guide library={ctx} />
            </main>
          ) : (
            <div className="landing">
              <div className="welcome">
                <div className="brand">
                  <Mark />
                  <span>Folio</span>
                </div>
                <div className="welcome-box">
                  <Importer initial />
                  {warning && <p className="error">{warning}</p>}
                </div>
                <button className="text-btn preview-spines" onClick={() => navigate('spines')}>
                  <Palette /> Explore the spine guide before importing
                </button>
              </div>
            </div>
          )}
          <div className={'toast ' + (toast && !dialog ? 'visible' : '')} role="status">
            <Check />
            {toast}
          </div>
        </BindingChoices.Provider>
      </SpinePhotos.Provider>
    </Context.Provider>
  )
}
const root = createRoot(document.getElementById('root'))
startup()
  .then((initial) => root.render(<Library initial={initial} />))
  .catch((e) =>
    root.render(
      <Library initial={{ records: [], warning: 'Could not open the saved library. ' + e.message }} />
    )
  )
