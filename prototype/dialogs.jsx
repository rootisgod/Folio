import { useState, useMemo, useRef } from 'react'
import {
  BookPlus,
  Library,
  ListFilter,
  Check,
  Download,
  UploadCloud,
  FileText,
  FileArchive,
  ArrowRight,
  AlertTriangle,
  Plus,
  Search,
  Trash2,
  ChevronRight,
} from 'lucide-react'
import { groupBooks, qty, count, matchBooks, fold, colors } from './catalogue.js'
import { Modal, Empty, useLibrary, oneLine } from './ui.jsx'
import { parseLibrary, decode, commitLibrary, hosted } from './imports.js'
import { compare } from './library.js'
import { binding } from './bindings.jsx'
import { BindingPreview, fit } from './shelves.jsx'
import { previewBackup, ReviewBackup, Transfer } from './workspace.jsx'
import { BookDetails } from './details.jsx'
import { RefreshSpines } from './refresh.jsx'
import { smartBooks, validRule } from './smart.js'
import { SmartEditor } from './smart-editor.jsx'
import { byStyle, evidence, previewBook } from './spines/registry.js'

function Collect({ dialog, close }) {
  const { workspace, setDialog, addBooks, navigate, lib } = useLibrary()
  const { ids, name, picked } = dialog
  const destination = picked ? 'a shelf' : 'a Study Shelf'
  function shelfButton(id, name, contents, icon) {
    const stored = new Set(contents)
    const added = ids.filter((book) => !stored.has(book)).length
    return (
      <button
        key={id}
        disabled={!added}
        onClick={() => {
          addBooks(id, ids, picked)
          if (id === 'desk') close()
          else navigate(id)
        }}
      >
        {icon}
        <b>{name}</b>
        <small>{added ? 'Add ' + qty(added) : 'Already added'}</small>
        {!!added && <ChevronRight />}
      </button>
    )
  }
  return (
    <Modal label={'Add to ' + destination} close={close}>
      <h2>
        Add {count(ids.length)} to {destination}
      </h2>
      <p>
        {ids.length === 1
          ? lib.byId.get(ids[0])?.title
          : (picked ? 'Only the books you selected. ' : 'Includes matches from every page. ') +
            'Books already on the shelf are skipped.'}
      </p>
      <div className="room-destinations">
        <button
          onClick={() => setDialog({ type: 'room', ids, name: name.slice(0, 64), previous: dialog, picked })}
        >
          <BookPlus />
          <b>New Study Shelf</b>
          <ChevronRight />
        </button>
        {picked && shelfButton('desk', 'Working Shelf', workspace.desk, <Library />)}
        {workspace.projects
          .filter((p) => !p.rule)
          .map((p) => shelfButton(p.id, p.name, p.ids, <i style={{ background: p.color }} />))}
      </div>
    </Modal>
  )
}
function ProjectForm({ dialog, close }) {
  const { workspace, modify, navigate, setDialog, notify, lib, picks } = useLibrary()
  const editing = dialog.room
  const [name, setName] = useState(editing?.name || dialog.name || '')
  const [desc, setDesc] = useState(editing?.desc || '')
  const [color, setColor] = useState(editing?.color || colors[workspace.projects.length % colors.length])
  const [deleting, setDeleting] = useState(false)
  const invalid = workspace.projects.some((p) => p.id !== editing?.id && fold(p.name) === fold(name))
  const [source, setSource] = useState(dialog.subject || '')
  const [smart, setSmart] = useState(!!(editing?.rule || dialog.rule))
  const [rule, setRule] = useState(editing?.rule || dialog.rule || { q: '', filters: [] })
  const canSwitch = !editing && !dialog.ids?.length && !dialog.rule
  const canChoose = canSwitch && !smart
  const matches = useMemo(
    () => (smart ? smartBooks(lib, rule, workspace.desk) : []),
    [smart, rule, lib, workspace.desk]
  )
  const incomplete = smart && !validRule(rule)
  const options = useMemo(
    () =>
      canChoose
        ? [
            { label: 'Themes', groups: groupBooks(lib.books, 'themes') },
            { label: 'Bible books', groups: groupBooks(lib.books, 'scriptures') },
          ]
        : [],
    [lib, canChoose]
  )
  function chooseSource(next) {
    if (!name.trim() || name === source) setName(next === 'desk' ? '' : next)
    setSource(next)
  }
  const selected = options.flatMap((option) => option.groups).find((group) => group.label === source)
  const ids = source === 'desk' ? workspace.desk : selected ? selected.books.map((b) => b.id) : dialog.ids
  const n = smart ? matches.length : ids?.length || 0
  const previewZoom = smart ? 0.46 : 0.54
  const sample = smart
    ? fit(matches, 346, previewZoom)
    : (canChoose || dialog.picked) && n
      ? fit(ids.map((id) => lib.byId.get(id)).filter(Boolean), 408, 0.54)
      : []
  const prior = dialog.from || dialog.previous
  const heading = (editing ? 'Edit ' : 'New ') + (smart ? 'Smart Shelf' : 'Study Shelf')
  function save(e) {
    e.preventDefault()
    if (!name.trim() || invalid || incomplete) return
    const next = {
      id: editing?.id || 'project-' + crypto.randomUUID(),
      name: name.trim(),
      desc: desc.trim(),
      color,
      ids: smart ? [] : editing?.ids || ids || [],
      ...(smart && { rule: { ...rule, q: rule.q.trim() } }),
    }
    const projects = editing
      ? workspace.projects.map((p) => (p.id === editing.id ? next : p))
      : [...workspace.projects, next]
    modify({ projects })
    if (dialog.picked) picks.reset()
    if (dialog.from) setDialog(dialog.from)
    else if (editing) close()
    else navigate(next.id)
    notify(editing ? 'Shelf updated' : n ? 'Shelf created with ' + count(n) : 'Shelf created')
  }
  function remove() {
    modify({ projects: workspace.projects.filter((p) => p.id !== editing.id) })
    navigate('home')
    notify('Shelf removed. All its books are still in your library.')
  }
  return (
    <Modal
      label={heading}
      close={close}
      panel={smart ? 'smart-form' : ''}
      onBack={prior ? () => setDialog(prior) : null}
    >
      {deleting ? (
        <>
          <h2>Remove “{editing.name}”?</h2>
          <p>All books will stay in your library and on your other shelves.</p>
          <div className="dialog-actions">
            <button className="btn light" onClick={() => setDeleting(false)}>
              Cancel
            </button>
            <button className="btn danger" onClick={remove}>
              Remove shelf
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={save}>
          <h2>{heading}</h2>
          {canSwitch && (
            <div className="shelf-modes" aria-label="Shelf type" role="group">
              <button type="button" aria-pressed={!smart} onClick={() => setSmart(false)}>
                <BookPlus /> Choose books
              </button>
              <button
                type="button"
                aria-pressed={smart}
                onClick={() => {
                  if (!rule.q && !rule.filters.length && selected)
                    setRule({
                      q: '',
                      filters: [
                        {
                          field: options[0].groups.includes(selected) ? 'themes' : 'scriptures',
                          value: selected.label,
                        },
                      ],
                    })
                  setSmart(true)
                }}
              >
                <ListFilter /> Smart Shelf
              </button>
            </div>
          )}
          {smart ? (
            <p>
              Folio keeps this shelf up to date with every import. Change the filters to change its books.
            </p>
          ) : (
            !editing && (
              <p>
                {n && !canChoose
                  ? 'Start with ' +
                    count(n) +
                    ' from your ' +
                    (prior || dialog.picked ? 'selection.' : 'Working Shelf.')
                  : 'Gather books for a theme, sermon or study. You can change the selection later.'}
              </p>
            )
          )}
          <div className="shelf-basics">
            <label className="field">
              Shelf name
              <input
                autoFocus
                placeholder="Romans sermon series"
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            {invalid && <p className="error">You already have a Study Shelf with this name.</p>}
            <label className="field">
              Description (optional)
              <input
                placeholder="What are you working on?"
                maxLength={180}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </label>
          </div>
          {smart && (
            <div className="shelf-rules">
              <SmartEditor rule={rule} setRule={setRule} />
              <p className="smart-count" role="status">
                {incomplete
                  ? rule.filters.length
                    ? 'Choose a value for each filter or remove it.'
                    : 'Enter search words or add a filter to start.'
                  : n
                    ? count(n) + ' on this shelf now'
                    : 'No matches yet. Future imports can fill this shelf.'}
              </p>
            </div>
          )}
          {canChoose && (
            <label className="field">
              Start with
              <select value={source} onChange={(e) => chooseSource(e.target.value)}>
                <option value="">Empty shelf</option>
                {!!workspace.desk.length && (
                  <option value="desk">Working Shelf · {count(workspace.desk.length)}</option>
                )}
                {options.map(({ label, groups }) =>
                  groups.length ? (
                    <optgroup key={label} label={label}>
                      {groups.map((g) => (
                        <option key={g.label} value={g.label}>
                          {g.label} · {count(g.books.length)}
                        </option>
                      ))}
                    </optgroup>
                  ) : null
                )}
              </select>
            </label>
          )}
          <div className="shelf-preview">
            {sample.length > 0 && (
              <div className="starting-shelf">
                <BindingPreview items={sample} zoom={previewZoom} />
                {n > sample.length && <span>+{qty(n - sample.length)}</span>}
              </div>
            )}
            <span className="field">Shelf colour</span>
            <div className="colors">
              {colors.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  style={{ background: c }}
                  aria-pressed={color === c}
                  aria-label={['Green', 'Brown', 'Blue', 'Red', 'Gold', 'Purple'][i]}
                  onClick={() => setColor(c)}
                >
                  {color === c && <Check />}
                </button>
              ))}
            </div>
          </div>
          <div className="dialog-actions">
            {editing && (
              <button className="text-btn error" type="button" onClick={() => setDeleting(true)}>
                <Trash2 />
                Remove shelf
              </button>
            )}
            <span className="spacer" />
            <button className="btn light" type="button" onClick={prior ? () => setDialog(prior) : close}>
              Cancel
            </button>
            <button className="btn" disabled={!name.trim() || invalid || incomplete}>
              {editing ? 'Save changes' : smart ? 'Create Smart Shelf' : 'Create shelf'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
function BookChoices({ books, selected, choose }) {
  const [limit, setLimit] = useState(60)
  return (
    <div className="choices">
      {books.slice(0, limit).map((book) => (
        <button key={book.id} onClick={() => choose(book.id)} aria-pressed={selected.has(book.id)}>
          <span className="binding-dot" style={{ background: binding(book).bg }} />
          <span>
            <strong>{book.title}</strong>
            <small>{[oneLine(book), book.series || book.type].filter(Boolean).join(' · ')}</small>
          </span>
          <span className="tick">{selected.has(book.id) && <Check />}</span>
        </button>
      ))}
      {books.length > limit && (
        <button className="more" onClick={() => setLimit(limit + 60)}>
          Show more
        </button>
      )}
      {!books.length && <p>No books match this selection.</p>}
    </div>
  )
}

function ReviewSelection({ close }) {
  const { picks, lib } = useLibrary()
  // Keep unchecked titles in place while reviewing so they can be reselected.
  const [original] = useState(() => Array.from(picks.ids, (id) => lib.byId.get(id)))
  const [q, setQ] = useState('')
  const books = useMemo(() => matchBooks(original, q, {}), [original, q])
  return (
    <Modal label="Selected books" panel="add-books" close={close}>
      <h2>Selected books</h2>
      <p>
        Untick any books you want to leave out.
        {original.length > 10 && ' Searching keeps your other books selected.'}
      </p>
      {original.length > 10 && (
        <label className="small-search">
          <Search />
          <input
            aria-label="Find in selection"
            placeholder="Find in selection"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      )}
      <BookChoices key={q} books={books} selected={picks.ids} choose={picks.toggle} />
      <div className="dialog-actions">
        <span aria-live="polite">{qty(picks.size)} selected</span>
        <span className="spacer" />
        <button className="btn light" onClick={close}>
          Done
        </button>
        <button className="btn" disabled={!picks.size} onClick={picks.collect}>
          <BookPlus /> Add to shelf
        </button>
      </div>
    </Modal>
  )
}

function AddBooks({ dialog, close }) {
  const { lib, workspace, modify, notify } = useLibrary()
  const project = workspace.projects.find((p) => p.id === dialog.id)
  const [ids, setIds] = useState(new Set(project.ids))
  const [q, setQ] = useState('')
  const [source, setSource] = useState('all')
  const choices = useMemo(
    () =>
      matchBooks(lib.books, q, {}).filter(
        (b) => source === 'all' || (source === 'desk' ? workspace.desk.includes(b.id) : ids.has(b.id))
      ),
    [lib, q, source, workspace, ids]
  )
  function choose(id) {
    const next = new Set(ids)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setIds(next)
  }
  function save() {
    modify({ projects: workspace.projects.map((p) => (p === project ? { ...p, ids: [...ids] } : p)) })
    close()
    notify('Saved “' + project.name + '”')
  }
  return (
    <Modal label="Choose books" panel="add-books" close={close}>
      <h2>Books for {project.name}</h2>
      <label className="small-search">
        <Search />
        <input
          autoFocus
          placeholder="Search titles, authors and subjects"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <div className="pair">
        <select aria-label="Choose from" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="all">Entire library</option>
          <option value="desk">Working Shelf</option>
          <option value="current">On this shelf</option>
        </select>
        <button
          className="text-btn"
          disabled={!choices.length}
          onClick={() => setIds(new Set([...ids, ...choices.map((b) => b.id)]))}
        >
          <Plus />
          Select all {qty(choices.length)}
        </button>
      </div>
      <BookChoices key={q + source} books={choices} selected={ids} choose={choose} />
      <div className="dialog-actions">
        <span>{qty(ids.size)} selected</span>
        <span className="spacer" />
        <button className="btn light" onClick={close}>
          Cancel
        </button>
        <button className="btn" onClick={save}>
          Save shelf
        </button>
      </div>
    </Modal>
  )
}

function OfflineDownload() {
  return (
    <a className="text-btn" href="./Folio.zip" download="Folio.zip">
      <Download /> Download offline ZIP
    </a>
  )
}

function SampleEntry() {
  const { startSample } = useLibrary()
  const items = ['totc', 'tntc', 'esvec', 'nac', 'bst', 'nivac', 'nicnt', 'ptw'].map((id) => {
    const series = byStyle.get(id)
    return previewBook(series, evidence(series).names[0])
  })
  return (
    <button className="sample-entry" aria-label="Explore sample library" onClick={startSample}>
      <BindingPreview items={items} zoom={0.25} />
      <span>
        <strong>Explore sample library</strong>
        <small>Try Folio without an export</small>
      </span>
      <ArrowRight />
    </button>
  )
}

function SkippedRows({ rows }) {
  const [open, setOpen] = useState(false)
  if (!rows.length) return null
  return (
    <details className="import-skipped" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{count(rows.length, 'row')} will be skipped</summary>
      {open && (
        <ul tabIndex={0} aria-label="Skipped rows">
          {rows.map((issue, index) => <li key={index}>{issue}</li>)}
        </ul>
      )}
    </details>
  )
}

function CoverSetting({ checked, change, disabled }) {
  return (
    <div className="setting">
      <label htmlFor="cover">
        Look up cover images
        <small>
          Only when you open book details, Folio sends that book’s resource ID to Logos for a cover. Your XML
          stays local.
        </small>
      </label>
      <input
        id="cover"
        className="switch"
        type="checkbox"
        disabled={disabled}
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
    </div>
  )
}

export function Importer({ close, initial }) {
  const { data, replace, notify, workspace, modify } = useLibrary()
  const [covers, setCovers] = useState(workspace.covers)
  const [preview, setPreview] = useState()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [hover, setHover] = useState(false)
  const input = useRef()
  const backupInput = useRef()
  async function read(file) {
    if (!file) return
    setError('')
    setBusy(true)
    try {
      if (/\.folio$/i.test(file.name)) {
        setPreview({ backup: await previewBackup(file) })
        return
      }
      const result = parseLibrary(decode(await file.arrayBuffer()))
      const delta = compare(data.records, result.records)
      setPreview({ ...result, name: file.name, ...delta })
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    setBusy(true)
    try {
      await commitLibrary(preview)
      replace({ records: preview.records, name: preview.name, arrivals: preview.arrivals })
      if (covers !== workspace.covers) modify({ covers })
      notify('Library updated · ' + count(preview.records.length, 'resource'))
    } catch {
      setError('Browser storage is unavailable. Check your browser’s storage permissions or available space.')
    } finally {
      setBusy(false)
    }
  }
  if (preview?.backup) return <ReviewBackup backup={preview.backup} cancel={() => setPreview(null)} />
  return (
    <>
      <h2>{preview ? 'Review import' : 'Import library'}</h2>
      {!preview ? (
        <>
          <p>
            In Logos, open your full Library, clear any filters and select all. Choose{' '}
            <b>Print/Export → Spreadsheet (Excel, etc.)</b> and save the XML file.
          </p>
          <input
            type="file"
            hidden
            ref={input}
            accept=".xml,.folio,application/xml,text/xml"
            onChange={(e) => {
              read(e.target.files[0])
              e.target.value = ''
            }}
          />
          <button
            className={'file-drop ' + (hover ? 'over' : '')}
            disabled={busy}
            onClick={() => input.current.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setHover(true)
            }}
            onDragLeave={() => setHover(false)}
            onDrop={(e) => {
              e.preventDefault()
              setHover(false)
              if (!busy) read(e.dataTransfer.files[0])
            }}
          >
            <UploadCloud />
            <strong>{busy ? 'Reading file…' : 'Drop your library XML here'}</strong>
            <span>or select a file from your computer</span>
          </button>
          <p className="muted">
            Your library stays in this browser.{data.name ? ' Current file: ' + data.name : ''}
          </p>
          {initial && (
            <>
              <input
                type="file"
                hidden
                ref={backupInput}
                accept=".folio"
                onChange={(e) => {
                  read(e.target.files[0])
                  e.target.value = ''
                }}
              />
              <div className="restore-entry">
                <button className="text-btn" disabled={busy} onClick={() => backupInput.current.click()}>
                  <FileArchive /> Restore a backup
                </button>
                {hosted && <OfflineDownload />}
              </div>
              {!busy && <SampleEntry />}
            </>
          )}
        </>
      ) : (
        <>
          <div className="file-name">
            <FileText />
            {preview.name}
          </div>
          <p>
            {count(preview.records.length, 'resource')} ready to import
            {preview.duplicates ? ' · ' + count(preview.duplicates, 'duplicate ID') + ' merged' : ''}.
          </p>
          <SkippedRows rows={preview.skipped} />
          <div className="delta">
            {['added', 'updated', 'removed'].map((key) => (
              <div key={key}>
                <strong>{qty(preview[key])}</strong>
                {key}
              </div>
            ))}
          </div>
          {!!preview.arrivals.length && (
            <p className="muted">
              Look for {count(preview.arrivals.length, 'new resource')} in <b>Discover → New arrivals</b>{' '}
              after import.
            </p>
          )}
          {!!preview.removed && (
            <p className="notice">
              <AlertTriangle />
              This replaces your catalogue. Check that the export includes all your books. Folio will remember
              where missing titles belong on your Study Shelves and Working Shelf if you import them again.
            </p>
          )}
          <CoverSetting checked={covers} change={setCovers} disabled={busy} />
          <div className="dialog-actions">
            <button
              className="btn light"
              disabled={busy}
              onClick={() => {
                setPreview(null)
                setError('')
              }}
            >
              Choose another file
            </button>
            <button className="btn" disabled={busy} onClick={save}>
              {busy ? 'Saving…' : data.records.length ? 'Replace library' : 'Open library'}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {error && preview && (
        <button
          className="text-btn"
          onClick={() => {
            if (covers !== workspace.covers) modify({ covers })
            replace({
              records: preview.records,
              name: preview.name,
              arrivals: preview.arrivals,
              warning: 'This import is temporary. It will close when the tab reloads.',
            })
          }}
        >
          Open for this session only <ArrowRight />
        </button>
      )}
    </>
  )
}

function Preferences({ close }) {
  const { workspace, modify, data, variant, setDesign } = useLibrary()
  const [backup, setBackup] = useState(null)
  if (backup) return <ReviewBackup backup={backup} cancel={() => setBackup(null)} />
  return (
    <>
      <h2>Library settings</h2>
      <div className="setting">
        <label htmlFor="appearance">Appearance</label>
        <select
          id="appearance"
          value={workspace.appearance}
          onChange={(e) => modify({ appearance: e.target.value })}
        >
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </div>
      <div className="setting">
        <label htmlFor="launch">
          Quick open<small>Shift-click opens a book unless you’re selecting a range.</small>
        </label>
        <select id="launch" value={workspace.target} onChange={(e) => modify({ target: e.target.value })}>
          <option value="desktop">Logos desktop</option>
          <option value="web">Logos web</option>
        </select>
      </div>
      <CoverSetting checked={workspace.covers} change={(covers) => modify({ covers })} />
      <div className="setting">
        <label htmlFor="cover-spines">
          Use cover colours for unknown spines
          <small>
            Estimate colours from online covers for this session. Saved local colours, known designs and
            photos stay intact.
          </small>
        </label>
        <input
          className="switch"
          id="cover-spines"
          type="checkbox"
          checked={workspace.coverSpines}
          onChange={(e) => modify({ coverSpines: e.target.checked })}
        />
      </div>
      <div className="setting">
        <label>
          Library overview<small>Try three ways of browsing your shelves.</small>
        </label>
        <button className="btn light" onClick={() => setDesign(variant, true)}>
          Compare layouts
        </button>
      </div>
      <div className="setting">
        <label>
          Library file
          <small>
            {data.name} · {count(data.records.length, 'resource')}
          </small>
        </label>
        <a className="text-btn" href="#sample" target="_blank" rel="noreferrer">
          Explore sample library <ArrowRight />
        </a>
      </div>
      <Transfer review={setBackup} />
      {hosted && (
        <div className="setting">
          <div>
            <b>Use Folio offline</b>
            <small>
              Unzip and open Folio.html. The offline copy starts empty. To move your shelves, save a full
              backup here and restore it there.
            </small>
          </div>
          <OfflineDownload />
        </div>
      )}
      <p className="muted">
        Use the arrow keys to move between spines. Press <b>Enter</b> for details or <b>Space</b> to select
        books. Use <b>W</b> for the Working Shelf, <b>S</b> to choose a shelf and <b>Esc</b> to stop
        selecting. Press <b>Ctrl K</b> to search.
      </p>
      <div className="dialog-actions">
        <button className="btn" onClick={close}>
          Done
        </button>
      </div>
    </>
  )
}
export function Dialogs() {
  const { dialog, setDialog, modify, sample } = useLibrary()
  if (!dialog || (sample && ['settings', 'import', 'refresh'].includes(dialog.type))) return null
  const close = () => setDialog(null)
  const props = { dialog, close }
  if (dialog.type === 'book') return <BookDetails key={dialog.id} {...props} />
  if (dialog.type === 'refresh') return <RefreshSpines close={close} />
  if (dialog.type === 'room') return <ProjectForm {...props} />
  if (dialog.type === 'collect') return <Collect {...props} />
  if (dialog.type === 'selection') return <ReviewSelection close={close} />
  if (dialog.type === 'add') return <AddBooks {...props} />
  return (
    <Modal
      close={close}
      panel={dialog.type === 'settings' ? 'library-settings' : ''}
      label={{ settings: 'Library settings', import: 'Import library', clear: 'Clear shelf' }[dialog.type]}
    >
      {dialog.type === 'settings' && <Preferences close={close} />}
      {dialog.type === 'import' && <Importer close={close} />}
      {dialog.type === 'clear' && (
        <>
          <h2>Clear your Working Shelf?</h2>
          <p>Your books stay in the library and on your saved Study Shelves.</p>
          <div className="dialog-actions">
            <button className="btn light" onClick={close}>
              Cancel
            </button>
            <button
              className="btn"
              onClick={() => {
                modify({ desk: [] })
                close()
              }}
            >
              Clear shelf
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
