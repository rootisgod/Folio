import { t, qty, count } from './i18n.js'
import { useState, useMemo, useRef, useEffect } from 'react'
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
import { groupBooks, matchBooks, fold, colors } from './catalogue.js'
import { rich, Modal, Empty, useLibrary, oneLine } from './ui.jsx'
import { parseLibrary, decode, hosted } from './imports.js'
import { serverMode } from './storage.js'
import { ServerBadge } from './server.jsx'
import { compare } from './library.js'
import { binding } from './bindings.jsx'
import { BindingPreview, fit } from './shelves.jsx'
import { previewBackup, ReviewBackup, Transfer } from './workspace.jsx'
import { BookDetails } from './details.jsx'
import { RefreshSpines } from './refresh.jsx'
import { LanguagePicker, Version } from './appearance.jsx'
import { smartBooks, validRule } from './smart.js'
import { SmartEditor } from './smart-editor.jsx'
import { byStyle, evidence, previewBook } from './spines/registry.js'

function Collect({ dialog, close }) {
  const { workspace, setDialog, addBooks, navigate, lib } = useLibrary()
  const { ids, name, picked } = dialog
  const destination = picked ? t('Add to a shelf') : t('Add to a Study Shelf')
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
        <small>{added ? t('Add {n}', { n: qty(added) }) : t('Already added')}</small>
        {!!added && <ChevronRight />}
      </button>
    )
  }
  return (
    <Modal label={destination} close={close}>
      <h2>
        {picked
          ? t('Add {books} to a shelf', { books: count(ids.length) })
          : t('Add {books} to a Study Shelf', { books: count(ids.length) })}
      </h2>
      <p>
        {ids.length === 1
          ? lib.byId.get(ids[0])?.title
          : (picked ? t('Only the books you selected.') : t('Includes matches from every page.')) +
            ' ' +
            t('Books already on the shelf are skipped.')}
      </p>
      <div className="room-destinations">
        <button
          onClick={() => setDialog({ type: 'room', ids, name: name.slice(0, 64), previous: dialog, picked })}
        >
          <BookPlus />
          <b>{t('New Study Shelf')}</b>
          <ChevronRight />
        </button>
        {picked && shelfButton('desk', t('Working Shelf'), workspace.desk, <Library />)}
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
            { label: t('Themes'), groups: groupBooks(lib.books, 'themes') },
            { label: t('Bible books'), groups: groupBooks(lib.books, 'scriptures') },
          ]
        : [],
    [lib, canChoose]
  )
  function chooseSource(next) {
    if (!name.trim() || name === t(source)) setName(next === 'desk' ? '' : t(next))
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
  const heading = smart
    ? editing
      ? t('Edit Smart Shelf')
      : t('New Smart Shelf')
    : editing
      ? t('Edit Study Shelf')
      : t('New Study Shelf')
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
    notify(
      editing
        ? t('Shelf updated')
        : n
          ? t('Shelf created with {books}', { books: count(n) })
          : t('Shelf created')
    )
  }
  function remove() {
    modify({ projects: workspace.projects.filter((p) => p.id !== editing.id) })
    navigate('home')
    notify(t('Shelf removed. All its books are still in your library.'))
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
          <h2>{t('Remove “{name}”?', { name: editing.name })}</h2>
          <p>{t('All books will stay in your library and on your other shelves.')}</p>
          <div className="dialog-actions">
            <button className="btn light" onClick={() => setDeleting(false)}>
              {t('Cancel')}
            </button>
            <button className="btn danger" onClick={remove}>
              {t('Remove shelf')}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={save}>
          <h2>{heading}</h2>
          {canSwitch && (
            <div className="shelf-modes" aria-label={t('Shelf type')} role="group">
              <button type="button" aria-pressed={!smart} onClick={() => setSmart(false)}>
                <BookPlus /> {t('Choose books')}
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
                <ListFilter /> {t('Smart Shelf')}
              </button>
            </div>
          )}
          {smart ? (
            <p>
              {t(
                'Folio keeps this shelf up to date with every import. Change the filters to change its books.'
              )}
            </p>
          ) : (
            !editing && (
              <p>
                {n && !canChoose
                  ? prior || dialog.picked
                    ? t('Start with {books} from your selection.', { books: count(n) })
                    : t('Start with {books} from your Working Shelf.', { books: count(n) })
                  : t('Gather books for a theme, sermon or study. You can change the selection later.')}
              </p>
            )
          )}
          <div className="shelf-basics">
            <label className="field">
              {t('Shelf name')}
              <input
                autoFocus
                placeholder={t('Romans sermon series')}
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            {invalid && <p className="error">{t('You already have a Study Shelf with this name.')}</p>}
            <label className="field">
              {t('Description (optional)')}
              <input
                placeholder={t('What are you working on?')}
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
                    ? t('Choose a value for each filter or remove it.')
                    : t('Enter search words or add a filter to start.')
                  : n
                    ? t('{books} on this shelf now', { books: count(n) })
                    : t('No matches yet. Future imports can fill this shelf.')}
              </p>
            </div>
          )}
          {canChoose && (
            <label className="field">
              {t('Start with')}
              <select value={source} onChange={(e) => chooseSource(e.target.value)}>
                <option value="">{t('Empty shelf')}</option>
                {!!workspace.desk.length && (
                  <option value="desk">
                    {t('Working Shelf')} · {count(workspace.desk.length)}
                  </option>
                )}
                {options.map(({ label, groups }) =>
                  groups.length ? (
                    <optgroup key={label} label={label}>
                      {groups.map((g) => (
                        <option key={g.label} value={g.label}>
                          {t(g.label)} · {count(g.books.length)}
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
            <span className="field">{t('Shelf colour')}</span>
            <div className="colors">
              {colors.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  style={{ background: c }}
                  aria-pressed={color === c}
                  aria-label={[t('Green'), t('Brown'), t('Blue'), t('Red'), t('Gold'), t('Purple')][i]}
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
                {t('Remove shelf')}
              </button>
            )}
            <span className="spacer" />
            <button className="btn light" type="button" onClick={prior ? () => setDialog(prior) : close}>
              {t('Cancel')}
            </button>
            <button className="btn" disabled={!name.trim() || invalid || incomplete}>
              {editing ? t('Save changes') : smart ? t('Create Smart Shelf') : t('Create shelf')}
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
          {t('Show more')}
        </button>
      )}
      {!books.length && <p>{t('No books match this selection.')}</p>}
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
    <Modal label={t('Selected books')} panel="add-books" close={close}>
      <h2>{t('Selected books')}</h2>
      <p>
        {t('Untick any books you want to leave out.')}
        {original.length > 10 && ' ' + t('Searching keeps your other books selected.')}
      </p>
      {original.length > 10 && (
        <label className="small-search">
          <Search />
          <input
            aria-label={t('Find in selection')}
            placeholder={t('Find in selection')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      )}
      <BookChoices key={q} books={books} selected={picks.ids} choose={picks.toggle} />
      <div className="dialog-actions">
        <span aria-live="polite">{t('{n} selected', { n: qty(picks.size) })}</span>
        <span className="spacer" />
        <button className="btn light" onClick={close}>
          {t('Done')}
        </button>
        <button className="btn" disabled={!picks.size} onClick={picks.collect}>
          <BookPlus /> {t('Add to shelf')}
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
    notify(t('Saved “{name}”', { name: project.name }))
  }
  return (
    <Modal label={t('Choose books')} panel="add-books" close={close}>
      <h2>{t('Books for {name}', { name: project.name })}</h2>
      <label className="small-search">
        <Search />
        <input
          autoFocus
          placeholder={t('Search titles, authors and subjects')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <div className="pair">
        <select aria-label={t('Choose from')} value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="all">{t('Entire library')}</option>
          <option value="desk">{t('Working Shelf')}</option>
          <option value="current">{t('On this shelf')}</option>
        </select>
        <button
          className="text-btn"
          disabled={!choices.length}
          onClick={() => setIds(new Set([...ids, ...choices.map((b) => b.id)]))}
        >
          <Plus />
          {t('Select all {n}', { n: qty(choices.length) })}
        </button>
      </div>
      <BookChoices key={q + source} books={choices} selected={ids} choose={choose} />
      <div className="dialog-actions">
        <span>{t('{n} selected', { n: qty(ids.size) })}</span>
        <span className="spacer" />
        <button className="btn light" onClick={close}>
          {t('Cancel')}
        </button>
        <button className="btn" onClick={save}>
          {t('Save shelf')}
        </button>
      </div>
    </Modal>
  )
}

function OfflineDownload() {
  return (
    <a className="text-btn" href="./Folio.zip" download="Folio.zip">
      <Download /> {t('Download offline ZIP')}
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
    <button className="sample-entry" aria-label={t('Explore sample library')} onClick={startSample}>
      <BindingPreview items={items} zoom={0.25} />
      <span>
        <strong>{t('Explore sample library')}</strong>
        <small>{t('Try Folio without an export')}</small>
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
      <summary>{t('{rows} will be skipped', { rows: count(rows.length, 'row') })}</summary>
      {open && (
        <ul tabIndex={0} aria-label={t('Skipped rows')}>
          {rows.map((issue, index) => (
            <li key={index}>{issue}</li>
          ))}
        </ul>
      )}
    </details>
  )
}

function CoverSetting({ checked, change, disabled }) {
  return (
    <div className="setting">
      <label htmlFor="cover">
        {t('Look up cover images')}
        <small>
          {t(
            'Only when you open book details, Folio sends that book’s resource ID to Logos for a cover. Your XML stays local.'
          )}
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
  const { data, replace, notify, workspace, modify, importLibrary, setReviewing } = useLibrary()
  const [covers, setCovers] = useState(workspace.covers)
  const [preview, setPreview] = useState()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [hover, setHover] = useState(false)
  const input = useRef()
  const backupInput = useRef()
  useEffect(() => {
    if (!serverMode || !initial || !(busy || preview)) return
    setReviewing(true)
    return () => setReviewing(false)
  }, [initial, busy, preview, setReviewing])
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
      await importLibrary(preview, covers)
      notify(t('Library updated · {total}', { total: count(preview.records.length, 'resource') }))
    } catch (error) {
      setError(
        serverMode
          ? error.message
          : t('Browser storage is unavailable. Check your browser’s storage permissions or available space.')
      )
    } finally {
      setBusy(false)
    }
  }
  if (preview?.backup) return <ReviewBackup backup={preview.backup} cancel={() => setPreview(null)} />
  return (
    <>
      <h2>{preview ? t('Review import') : t('Import library')}</h2>
      {!preview ? (
        <>
          <p>
            {rich(
              'In Logos, open your full Library, clear any filters and select all. Choose {export} and save the XML file.',
              { export: <b>{t('Print/Export → Spreadsheet (Excel, etc.)')}</b> }
            )}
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
            <strong>{busy ? t('Reading file…') : t('Drop your library XML here')}</strong>
            <span>{t('or select a file from your computer')}</span>
          </button>
          <p className="muted">
            {serverMode
              ? t('Your library is saved on your Folio server. The XML file stays on this device.')
              : t('Your library stays in this browser.')}
            {data.name ? ' ' + t('Current file: {file}', { file: data.name }) : ''}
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
                  <FileArchive /> {t('Restore a backup')}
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
            {t('{total} ready to import', { total: count(preview.records.length, 'resource') })}
            {preview.duplicates
              ? ' · ' + t('{ids} merged', { ids: count(preview.duplicates, 'duplicate ID') })
              : ''}
            .
          </p>
          {serverMode && <p className="muted">{t('Changes apply to every device using this server.')}</p>}
          <SkippedRows rows={preview.skipped} />
          <div className="delta">
            {['added', 'updated', 'removed'].map((key) => (
              <div key={key}>
                <strong>{qty(preview[key])}</strong>
                {{ added: t('added'), updated: t('updated'), removed: t('removed') }[key]}
              </div>
            ))}
          </div>
          {!!preview.arrivals.length && (
            <p className="muted">
              {rich('Look for {total} in {place} after import.', {
                total: count(preview.arrivals.length, 'new resource'),
                place: <b>{t('Discover → New arrivals')}</b>,
              })}
            </p>
          )}
          {!!preview.removed && (
            <p className="notice">
              <AlertTriangle />
              {t(
                'This replaces your catalogue. Check that the export includes all your books. Folio will remember where missing titles belong on your Study Shelves and Working Shelf if you import them again.'
              )}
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
              {t('Choose another file')}
            </button>
            <button className="btn" disabled={busy} onClick={save}>
              {busy ? t('Saving…') : data.records.length ? t('Replace library') : t('Open library')}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!serverMode && error && preview && (
        <button
          className="text-btn"
          onClick={() => {
            if (covers !== workspace.covers) modify({ covers })
            replace({
              records: preview.records,
              name: preview.name,
              arrivals: preview.arrivals,
              warning: t('This import is temporary. It will close when the tab reloads.'),
            })
          }}
        >
          {t('Open for this session only')} <ArrowRight />
        </button>
      )}
    </>
  )
}

function RecentCovers({ clear }) {
  const [status, setStatus] = useState('')
  async function empty() {
    setStatus('busy')
    try {
      await clear()
      setStatus('cleared')
    } catch {
      setStatus('error')
    }
  }
  return (
    <div className="setting">
      <div>
        <b>{t('Recent covers')}</b>
        <small>{t('This browser can keep up to 16 Logos covers for seven days. Backups exclude them.')}</small>
        {status === 'cleared' && <small role="status">{t('Recent covers cleared.')}</small>}
        {status === 'error' && <small role="alert">{t('Couldn’t clear recent covers. Check browser storage.')}</small>}
      </div>
      <button className="btn light" onClick={empty} disabled={status === 'busy' || status === 'cleared'}>
        {t('Clear recent covers')}
      </button>
    </div>
  )
}

function Preferences({ close }) {
  const { workspace, modify, data, variant, setDesign, serverStatus, coverSession } = useLibrary()
  const [backup, setBackup] = useState(null)
  if (backup) return <ReviewBackup backup={backup} cancel={() => setBackup(null)} />
  return (
    <>
      <div className="settings-title">
        <h2>{t('Library settings')}</h2>
        <Version />
      </div>
      {serverMode && (
        <div className="server-settings">
          <ServerBadge status={serverStatus} />
          <small>{t('Changes apply to every device using this server.')}</small>
        </div>
      )}
      <LanguagePicker />
      {serverMode && <Transfer review={setBackup} />}
      <div className="setting">
        <label htmlFor="appearance">{t('Appearance')}</label>
        <select
          id="appearance"
          value={workspace.appearance}
          onChange={(e) => modify({ appearance: e.target.value })}
        >
          <option value="system">{t('System')}</option>
          <option value="light">{t('Light')}</option>
          <option value="dark">{t('Dark')}</option>
        </select>
      </div>
      <div className="setting">
        <label htmlFor="launch">
          {serverMode ? t('Quick open on this device') : t('Quick open')}
          <small>{t('Shift-click opens a book unless you’re selecting a range.')}</small>
        </label>
        <select id="launch" value={workspace.target} onChange={(e) => modify({ target: e.target.value })}>
          <option value="desktop">{t('Logos desktop')}</option>
          <option value="web">{t('Logos web')}</option>
        </select>
      </div>
      <CoverSetting checked={workspace.covers} change={(covers) => modify({ covers })} />
      {coverSession.clearCache && <RecentCovers clear={coverSession.clearCache} />}
      <div className="setting">
        <label htmlFor="cover-spines">
          {t('Use cover colours for unknown spines')}
          <small>
            {t(
              'Estimate colours from covers. Saved local colours, known designs and photos stay intact.'
            )}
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
          {t('Library overview')}
          <small>{t('Try three ways of browsing your shelves.')}</small>
        </label>
        <button className="btn light" onClick={() => setDesign(variant, true)}>
          {t('Compare layouts')}
        </button>
      </div>
      <div className="setting">
        <label>
          {t('Library file')}
          <small>
            {data.name} · {count(data.records.length, 'resource')}
          </small>
        </label>
        <a className="text-btn" href="#sample" target="_blank" rel="noreferrer">
          {t('Explore sample library')} <ArrowRight />
        </a>
      </div>
      {!serverMode && <Transfer review={setBackup} />}
      {hosted && (
        <div className="setting">
          <div>
            <b>{t('Use Folio offline')}</b>
            <small>
              {t(
                'Unzip and open Folio.html. The offline copy starts empty. To move your shelves, save a full backup here and restore it there.'
              )}
            </small>
          </div>
          <OfflineDownload />
        </div>
      )}
      <p className="muted">
        {rich(
          'Use the arrow keys to move between spines. Press {enter} for details or {space} to select books. Use {w} for the Working Shelf, {s} to choose a shelf and {esc} to stop selecting. Press {search} to search.',
          {
            enter: <b>Enter</b>,
            space: <b>{t('Space')}</b>,
            w: <b>W</b>,
            s: <b>S</b>,
            esc: <b>Esc</b>,
            search: <b>Ctrl K</b>,
          }
        )}
      </p>
      <div className="dialog-actions">
        <button className="btn" onClick={close}>
          {t('Done')}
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
      label={
        { settings: t('Library settings'), import: t('Import library'), clear: t('Clear shelf') }[dialog.type]
      }
    >
      {dialog.type === 'settings' && <Preferences close={close} />}
      {dialog.type === 'import' && <Importer close={close} />}
      {dialog.type === 'clear' && (
        <>
          <h2>{t('Clear your Working Shelf?')}</h2>
          <p>{t('Your books stay in the library and on your saved Study Shelves.')}</p>
          <div className="dialog-actions">
            <button className="btn light" onClick={close}>
              {t('Cancel')}
            </button>
            <button
              className="btn"
              onClick={() => {
                modify({ desk: [] })
                close()
              }}
            >
              {t('Clear shelf')}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
