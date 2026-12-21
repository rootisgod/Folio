import { useState, useMemo, useRef } from 'react'
import {
  BookPlus,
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
import { smartBooks, validRule } from './smart.js'
import { SmartEditor } from './smart-editor.jsx'
import { byStyle, evidence, previewBook } from './spines/registry.js'

function Collect({ dialog, close }) {
  const { workspace, setDialog, modify, navigate, notify, lib } = useLibrary()
  const { ids, name } = dialog
  function addTo(project) {
    const contents = [...new Set([...project.ids, ...ids])]
    modify({ projects: workspace.projects.map((p) => (p === project ? { ...p, ids: contents } : p)) })
    navigate(project.id)
    notify('Added ' + count(contents.length - project.ids.length) + ' to “' + project.name + '”')
  }
  return (
    <Modal label="Add to a Study Shelf" close={close}>
      <h2>Add {count(ids.length)} to a Study Shelf</h2>
      <p>
        {ids.length === 1
          ? lib.byId.get(ids[0])?.title
          : 'Includes matches from every page. Books already on the shelf are skipped.'}
      </p>
      <div className="room-destinations">
        <button onClick={() => setDialog({ type: 'room', ids, name: name.slice(0, 64), previous: dialog })}>
          <BookPlus />
          <b>New Study Shelf</b>
          <ChevronRight />
        </button>
        {workspace.projects
          .filter((p) => !p.rule)
          .map((p) => {
            const inRoom = new Set(p.ids)
            const added = ids.filter((id) => !inRoom.has(id)).length
            return (
              <button key={p.id} disabled={!added} onClick={() => addTo(p)}>
                <i style={{ background: p.color }} />
                <b>{p.name}</b>
                <small>{added ? 'Add ' + qty(added) : 'Already added'}</small>
                {!!added && <ChevronRight />}
              </button>
            )
          })}
      </div>
    </Modal>
  )
}
function ProjectForm({ dialog, close }) {
  const { workspace, modify, navigate, setDialog, notify, lib } = useLibrary()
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
    : canChoose && n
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
                  ? 'Start with ' + count(n) + ' from your ' + (prior ? 'selection.' : 'Working Shelf.')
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
function AddBooks({ dialog, close }) {
  const { lib, workspace, modify, notify } = useLibrary()
  const project = workspace.projects.find((p) => p.id === dialog.id)
  const [ids, setIds] = useState(new Set(project.ids))
  const [q, setQ] = useState('')
  const [source, setSource] = useState('all')
  const [limit, setLimit] = useState(60)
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
          onChange={(e) => {
            setQ(e.target.value)
            setLimit(60)
          }}
        />
      </label>
      <div className="pair">
        <select
          aria-label="Choose from"
          value={source}
          onChange={(e) => {
            setSource(e.target.value)
            setLimit(60)
          }}
        >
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
      <div className="choices" key={q + source}>
        {choices.slice(0, limit).map((b) => (
          <button key={b.id} onClick={() => choose(b.id)} aria-pressed={ids.has(b.id)}>
            <span className="binding-dot" style={{ background: binding(b).bg }} />
            <span>
              <strong>{b.title}</strong>
              <small>{[oneLine(b), b.series || b.type].filter(Boolean).join(' · ')}</small>
            </span>
            <span className="tick">{ids.has(b.id) && <Check />}</span>
          </button>
        ))}
        {choices.length > limit && (
          <button className="more" onClick={() => setLimit(limit + 60)}>
            Show more
          </button>
        )}
        {!choices.length && <p>No books match this selection.</p>}
      </div>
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

export function Importer({ close, initial }) {
  const { data, replace, notify } = useLibrary()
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
            {count(preview.records.length, 'resource')} in this export
            {preview.duplicates ? ' · ' + qty(preview.duplicates) + ' duplicate IDs merged' : ''}.
          </p>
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
          onClick={() =>
            replace({
              records: preview.records,
              name: preview.name,
              arrivals: preview.arrivals,
              warning: 'This import is temporary. It will close when the tab reloads.',
            })
          }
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
        <label htmlFor="launch">
          Quick open<small>Shift-click a spine to open it immediately.</small>
        </label>
        <select id="launch" value={workspace.target} onChange={(e) => modify({ target: e.target.value })}>
          <option value="desktop">Logos desktop</option>
          <option value="web">Logos web</option>
        </select>
      </div>
      <div className="setting">
        <label htmlFor="cover">
          Look up cover images
          <small>
            When inspecting a book, send its resource ID to the Logos cover service. Your XML stays local.
          </small>
        </label>
        <input
          className="switch"
          id="cover"
          type="checkbox"
          checked={workspace.covers}
          onChange={(e) => modify({ covers: e.target.checked })}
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
        Use the arrow keys on a spine, <b>Enter</b> for details, <b>W</b> for the Working Shelf or <b>S</b>{' '}
        for Study Shelves. Press <b>Ctrl K</b> to search.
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
  if (!dialog || (sample && ['settings', 'import'].includes(dialog.type))) return null
  const close = () => setDialog(null)
  const props = { dialog, close }
  if (dialog.type === 'book') return <BookDetails key={dialog.id} {...props} />
  if (dialog.type === 'room') return <ProjectForm {...props} />
  if (dialog.type === 'collect') return <Collect {...props} />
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
