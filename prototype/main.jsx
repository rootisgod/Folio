import { setLanguage, t, count } from './i18n.js'
import { useMemo, useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Library as ShelfIcon, Palette, Search, X, PanelLeftClose, PanelLeftOpen, Check } from 'lucide-react'
import { catalogue } from './catalogue.js'
import { resolveProjects, shelfDefinitions } from './smart.js'
import { sampleLibrary, sampleShelves } from './sample.js'
import { LibraryMap } from './library-map.jsx'
import { useBrowsing } from './navigation.js'
import { AppearanceButton, LanguagePicker, Version } from './appearance.jsx'
import { workspaceFrom } from './setup.js'
import { readPreferences } from './preferences.js'
import { checkSpine, hosted, spineURLs } from './imports.js'
import { storage, serverMode } from './storage.js'
import { ServerBadge, ServerNotice, ServerUnavailable, useServerChanges } from './server.jsx'
import { Mark, Context, useLibrary } from './ui.jsx'
import { SpinePhotos, BindingChoices } from './bindings.jsx'
import { CoverStrips, useCoverSession } from './covers.jsx'
import { Home, variants } from './home.jsx'
import { SpineTooltips } from './shelves.jsx'
import { SelectBooks, SelectionBar, useBookSelection } from './selection.jsx'
import { Browse } from './browse.jsx'
import { links } from './details.jsx'
import { Dialogs, Importer } from './dialogs.jsx'
import './style.css'
import './room-art.css'
import { SideNav } from './sidebar.jsx'
import { Guide } from './spines/Guide.jsx'
import './features.css'
import './selection.css'

function Topbar({ searchRef, search, collapse, setCollapse }) {
  const {
    lib,
    nav,
    workspace,
    clearQuery,
    navigate,
    dropProps,
    sample,
    exitSample,
    serverStatus,
    setDialog,
  } = useLibrary()
  return (
    <header className="topbar">
      <button
        className="icon-btn sidebar-toggle"
        aria-label={collapse ? t('Show sidebar') : t('Hide sidebar')}
        aria-expanded={!collapse}
        aria-controls={collapse ? undefined : 'sidebar'}
        title={collapse ? t('Show sidebar') : t('Hide sidebar')}
        onClick={() => setCollapse(!collapse)}
      >
        {collapse ? <PanelLeftOpen /> : <PanelLeftClose />}
      </button>
      <label className="search">
        <Search />
        <input
          aria-label={t('Search entire library')}
          ref={searchRef}
          spellCheck={false}
          placeholder={sample ? t('Search…') : t('Search books, authors, subjects…')}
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
          <button className="icon-btn" aria-label={t('Clear search')} onClick={clearQuery}>
            <X />
          </button>
        ) : (
          <kbd>Ctrl K</kbd>
        )}
      </label>
      <span className="spacer" />
      {sample && (
        <div className="sample-mode">
          <div>
            <span>{t('Sample library')}</span>
            <small>{t('Changes aren’t saved')}</small>
          </div>
          <button className="btn light" onClick={exitSample}>
            {t('Exit sample')}
          </button>
        </div>
      )}
      {serverMode && !sample && (
        <button
          className="server-access"
          title={t('Backup and restore')}
          aria-label={t('Backup and restore')}
          onClick={() => setDialog({ type: 'settings' })}
        >
          <ServerBadge status={serverStatus} />
        </button>
      )}
      <AppearanceButton />
      <SelectBooks />
      <button
        className="btn desk-btn"
        aria-current={nav.place === 'desk' ? 'page' : undefined}
        onClick={() => navigate('desk')}
        {...dropProps('desk')}
      >
        <ShelfIcon />
        {t('Working Shelf')}
        <span>{workspace.desk.filter((id) => lib.byId.has(id)).length}</span>
      </button>
    </header>
  )
}
const stripMap = (rows) => new Map(rows.map((row) => [row.id, { ...row, position: null }]))

function Library({ initial, sample, startSample, exitSample }) {
  const [{ name, records, arrivals }, setData] = useState(initial)
  const data = useMemo(() => ({ name, records, arrivals }), [name, records, arrivals])
  const [saved, setWorkspace] = useState(() => {
    const preferences = initial.workspace && !sample ? initial.workspace : readPreferences()
    return workspaceFrom(
      sample
        ? { ...initial.workspace, appearance: preferences.appearance, language: preferences.language }
        : preferences
    )
  })
  const lib = useMemo(() => catalogue(data.records, data.arrivals), [data, saved.language])
  const projects = useMemo(
    () => resolveProjects(saved.projects, lib, saved.desk),
    [saved.projects, lib, saved.desk]
  )
  const workspace = { ...saved, projects }
  const [savedStrips, setSavedStrips] = useState(() => stripMap(initial.artwork?.strips || []))
  const [artworkReady, setArtworkReady] = useState(initial.artwork ? true : null)
  const [coverFiles, setCoverFiles] = useState(new Map())
  const coverSession = useCoverSession({
    automatic: workspace.coverSpines,
    online: workspace.covers,
    saved: savedStrips,
    books: lib.books,
    remember: !sample && (hosted || serverMode) && 'serviceWorker' in navigator && 'caches' in window,
    files: coverFiles,
    saveFile: !sample && !serverMode && artworkReady ? changeCover : null,
  })
  async function changeCover(id, file) {
    const row = await storage.storeCover(id, file)
    setCoverFiles((current) => {
      const next = new Map(current)
      if (row) next.set(id, row)
      else next.delete(id)
      return next
    })
  }
  function addStrips(rows) {
    if (rows.length) setSavedStrips((previous) => new Map([...previous, ...stripMap(rows)]))
  }
  const [warning, setWarning] = useState(initial.warning)
  const browsing = useBrowsing(lib, projects, sample)
  const { nav, dialog, navigate, search, clearQuery, setDialog } = browsing
  const picks = useBookSelection(nav, setDialog, notify)
  const [photos, setPhotos] = useState(() => initial.artwork?.photos || new Map())
  useEffect(() => {
    if (sample || serverMode) return
    let active = true
    storage
      .readArtwork()
      .then(({ photos, strips, covers }) => {
        if (!active) {
          for (const url of photos.values()) URL.revokeObjectURL(url)
          return
        }
        setPhotos(photos)
        setCoverFiles(covers)
        setSavedStrips(stripMap(strips))
        setArtworkReady(true)
      })
      .catch(() => {
        if (!active) return
        setArtworkReady(false)
        setWarning(t('Local artwork is unavailable. Check browser storage permissions.'))
      })
    return () => {
      active = false
    }
  }, [sample])
  async function changeSpine(id, file) {
    if (sample) return
    if (file) await checkSpine(file)
    await storage.storeSpine(id, file)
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
    const next = { ...saved, ...change }
    if (sample && change.language) next.projects = sampleShelves(saved.projects, saved.language)
    if (change.projects) next.projects = shelfDefinitions(change.projects)
    setWorkspace(next)
    if (sample) return
    try {
      storage.saveWorkspace(next, change)
    } catch {
      setWarning(t('Workspace changes are available only in this tab. Check browser storage.'))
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
  function create(ids, from) {
    const picked = !ids && picks.size > 0
    setDialog({ type: 'room', ids: picked ? [...picks.ids] : ids || [], from, picked })
  }
  function editProject(room) {
    setDialog({ type: 'room', room })
  }
  function inspect(book, event, from, discovery) {
    if (event && (picks.active || event.ctrlKey || event.metaKey)) {
      picks.toggle(book.id, event.currentTarget, event.shiftKey)
      return
    }
    if (event?.shiftKey && !sample) {
      const urls = links(book)
      if (workspace.target === 'web') window.open(urls.web, '_blank', 'noopener,noreferrer')
      else location.href = urls.desktop
      return
    }
    setDialog({ type: 'book', id: book.id, from, discovery })
  }
  function put(place, id, add) {
    if (add) return addBooks(place, [id])
    const project = workspace.projects.find((p) => p.id === place)
    if (!lib.byId.has(id) || project?.rule || (!project && place !== 'desk')) return
    saveBooks(
      project,
      (project ? project.ids : workspace.desk).filter((v) => v !== id)
    )
    notify(t('Removed from {shelf}', { shelf: project ? '“' + project.name + '”' : t('your Working Shelf') }))
  }
  function addBooks(place, incoming, picked = false) {
    const project = workspace.projects.find((p) => p.id === place)
    if (project?.rule || (!project && place !== 'desk')) return
    const ids = project ? project.ids : workspace.desk
    const name = project ? '“' + project.name + '”' : t('your Working Shelf')
    const next = new Set(ids)
    for (const id of incoming) if (lib.byId.has(id)) next.add(id)
    const added = next.size - ids.length
    if (!added) return notify(t('Already on {shelf}', { shelf: name }))
    saveBooks(project, [...next])
    if (picked) picks.reset()
    notify(t('Added {books} to {shelf}', { books: count(added), shelf: name }))
  }
  function saveBooks(project, updated) {
    modify(
      project
        ? { projects: workspace.projects.map((p) => (p === project ? { ...p, ids: updated } : p)) }
        : { desk: updated }
    )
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
        const id = e.dataTransfer.getData('application/x-folio-book')
        if (picks.ids?.has(id)) addBooks(place, picks.ids, true)
        else if (lib.byId.has(id)) put(place, id, true)
      },
    }
  }
  function replace(data) {
    picks.reset()
    coverSession.reset()
    setData(data)
    setWarning(data.warning || '')
    setSeed(0)
    navigate('home')
  }
  const [replacing, setReplacing] = useState(false)
  async function saveReplacement(write) {
    setReplacing(true)
    try {
      await write
    } finally {
      setReplacing(false)
    }
  }
  async function importLibrary({ name, records, arrivals }, covers) {
    const library = { name, records, arrivals }
    const next = { ...saved, covers }
    await saveReplacement(storage.commitLibrary(library, next))
    replace(library)
    if (serverMode) setWorkspace(next)
    else if (covers !== saved.covers) modify({ covers })
  }
  function replaceArtwork({ photos: next, strips }) {
    for (const url of photos.values()) URL.revokeObjectURL(url)
    setPhotos(next)
    setSavedStrips(stripMap(strips))
    setArtworkReady(true)
  }
  async function restore(backup) {
    if (sample) return
    // Old backups predate language selection. Keep the reader's current choice.
    backup = { ...backup, workspace: { language: saved.language, ...backup.workspace } }
    await saveReplacement(storage.restoreSetup(backup))
    setLanguage(backup.workspace.language)
    replaceArtwork({ photos: spineURLs(backup.artwork), strips: backup.strips })
    setWorkspace(workspaceFrom(backup.workspace))
    if (comparison) compareLayout(null)
    replace(backup.library)
    notify(t('Backup restored'))
  }
  useEffect(() => {
    function handle(e) {
      if (dialog || replacing) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      }
      if (e.defaultPrevented || e.target.closest('input,textarea,select,.picker,[contenteditable]')) return
      if (picks.active && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        picks.selectPage()
      }
      if (e.key === 'Escape') {
        if (picks.active) picks.reset()
        else clearQuery()
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  })
  const [reviewing, setReviewing] = useState(false)
  const serverStatus = useServerChanges(
    sample,
    (!!records.length && !!dialog) || picks.active || reviewing,
    (next) => {
      setLanguage(next.workspace.language)
      setWorkspace(next.workspace)
      if (next.artwork) replaceArtwork(next.artwork)
      if (next.records) {
        coverSession.reset()
        setData({ name: next.name, records: next.records, arrivals: next.arrivals })
      }
      if (nav.place.startsWith('project-') && !next.workspace.projects.some((p) => p.id === nav.place)) {
        navigate('home')
      }
    }
  )
  const ctx = {
    serverStatus,
    serverNotice: serverMode && !sample && <ServerNotice status={serverStatus} />,
    setReviewing,
    importLibrary,
    replacing,
    data,
    sample,
    startSample,
    exitSample,
    workspace,
    coverSession,
    artworkReady,
    addStrips,
    photos,
    changeSpine,
    lib,
    notify,
    modify,
    ...browsing,
    inspect,
    put,
    addBooks,
    picks,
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
            <div
              inert={replacing}
              className={'app ' + (collapse ? 'collapsed ' : '') + (picks.active ? 'selecting' : '')}
            >
              {!collapse && <SideNav />}
              <CoverStrips.Provider value={coverSession.strips}>
                <main>
                  <Topbar {...{ searchRef, search, collapse, setCollapse }} />
                  <SelectionBar />
                  {warning && <div className="warning">{warning}</div>}
                  <SpineTooltips>
                    <div className="page" ref={picks.page}>
                      {nav.place === 'home' ? (
                        <Home />
                      ) : nav.place === 'spines' ? (
                        <Guide library={ctx} />
                      ) : nav.place === 'map' ? (
                        <LibraryMap />
                      ) : (
                        <Browse key={nav.place} />
                      )}
                    </div>
                  </SpineTooltips>
                </main>
                <Dialogs />
              </CoverStrips.Provider>
            </div>
          ) : nav.place === 'spines' ? (
            <main>
              <Guide library={ctx} />
            </main>
          ) : (
            <div className="landing">
              <div className="welcome-preferences" inert={replacing}>
                <LanguagePicker compact />
                <AppearanceButton />
              </div>
              <div className="welcome">
                <h1 className="brand">
                  <Mark />
                  <span>Folio</span>
                </h1>
                {hosted && (
                  <p className="welcome-intro">{t('Browse your Logos library on virtual bookshelves.')}</p>
                )}
                <div className="welcome-box">
                  <Importer initial />
                  {warning && <p className="error">{warning}</p>}
                </div>
                <button
                  className="text-btn preview-spines"
                  disabled={replacing}
                  onClick={() => navigate('spines')}
                >
                  <Palette /> {t('Explore the spine guide before importing')}
                </button>
                <Version />
              </div>
            </div>
          )}
          {(!dialog || !records.length) && ctx.serverNotice}
          <div
            className={
              'toast ' + (toast && !dialog && (!serverMode || serverStatus === 'saved') ? 'visible' : '')
            }
            role="status"
          >
            <Check />
            {toast}
          </div>
        </BindingChoices.Provider>
      </SpinePhotos.Provider>
    </Context.Provider>
  )
}
// A fresh tree isolates sample navigation, photos and shelf changes from the saved library.
function App({ initial }) {
  const [demo, setDemo] = useState(() => (location.hash === '#sample' ? sampleLibrary() : null))
  function switchLibrary(next) {
    if (serverMode && !next) {
      history.replaceState(null, '', '#home')
      location.reload()
      return
    }
    setLanguage(readPreferences().language)
    window.scrollTo(0, 0)
    setDemo(next)
  }
  return (
    <Library
      key={demo ? 'sample' : 'personal'}
      initial={demo || initial}
      sample={!!demo}
      startSample={() => switchLibrary(sampleLibrary())}
      exitSample={() => switchLibrary(null)}
    />
  )
}
setLanguage(readPreferences().language)
const root = createRoot(document.getElementById('root'))
storage
  .startup()
  .then((initial) => {
    if (initial.workspace) setLanguage(initial.workspace.language)
    root.render(<App initial={initial} />)
  })
  .catch((e) =>
    root.render(
      serverMode ? (
        <ServerUnavailable />
      ) : (
        <App initial={{ records: [], warning: t('Could not open the saved library.') + ' ' + e.message }} />
      )
    )
  )
