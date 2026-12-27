import { msg } from './languages.js'
import { t, count, qty } from './i18n.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Database, ShieldCheck, RotateCw } from 'lucide-react'
import { protectedSpine } from './bindings.jsx'
import { BindingPreview } from './shelves.jsx'
import { rich, Modal, useLibrary } from './ui.jsx'
import { refreshSpines } from './refresh.js'
import { serverMode } from './storage.js'
import './refresh.css'

function ChooseCatalog({ start, plan, total }) {
  const input = useRef()
  const [over, setOver] = useState(false)
  const saved = plan.filter((job) => job.digest).length
  return (
    <>
      <p>
        {t(
          'Use covers saved by Logos to colour the spines in your library. Folio only redraws spines for new or changed covers.'
        )}
      </p>
      <div className="delta">
        <div>
          <strong>{qty(plan.length - saved)}</strong>
          {t('To match')}
        </div>
        <div>
          <strong>{qty(saved)}</strong>
          {t('Saved spines')}
        </div>
        <div>
          <strong>{qty(total - plan.length)}</strong>
          {t('Protected')}
        </div>
      </div>
      <p className="muted">
        {t('Built-in designs, your series choices, photos and manual adjustments stay intact.')}
      </p>
      {plan.length ? (
        <>
          <input
            ref={input}
            type="file"
            hidden
            accept=".db,.sqlite,.sqlite3"
            onChange={(e) => {
              if (e.target.files.length) start(e.target.files[0])
              e.target.value = ''
            }}
          />
          <button
            className={'file-drop' + (over ? ' over' : '')}
            onClick={() => input.current.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setOver(false)
              if (e.dataTransfer.files.length) start(e.dataTransfer.files[0])
            }}
          >
            <Database />
            <strong>{t('Choose catalog.db')}</strong>
            <span>{t('Quit Logos first, then click here or drop the file')}</span>
          </button>
          <details>
            <summary>{t('Where can I find catalog.db?')}</summary>
            <p>
              <b>Mac</b> {t('· In Finder, press ⇧⌘G and paste')}
            </p>
            <code>~/Library/Application Support/Logos4/Data/</code>
            <p>
              <b>Windows</b> {t('· In File Explorer, enter')}
            </p>
            <code>%LOCALAPPDATA%\Logos\Data\</code>
            <p>
              {rich(
                'Open your profile folder, then {folder}. Choose {file}. If you have several profiles, use the one you exported from.',
                { folder: <b>LibraryCatalog</b>, file: <b>catalog.db</b> }
              )}
            </p>
          </details>
          <p className="muted refresh-private">
            <ShieldCheck />{' '}
            {serverMode
              ? t(
                  'Folio saves spine colours and cover fingerprints on your server. The database and covers stay on this device.'
                )
              : t(
                  'Folio reads the file locally. It never edits the file or contacts Logos during a refresh.'
                )}
          </p>
        </>
      ) : (
        <p>{t('Every book already has a protected design.')}</p>
      )}
    </>
  )
}

const labels = {
  new: msg('New'),
  updated: msg('Updated'),
  unchanged: msg('Unchanged'),
  protected: msg('Protected'),
  missing: msg('Missing'),
  unreadable: msg('Unreadable'),
}
function Progress({ run, total }) {
  const { lib } = useLibrary()
  const { phase, stats, examples, problems } = run
  const checked = Object.values(stats).reduce((sum, n) => sum + n, 0)
  const done = phase === 'complete'
  const saved = stats.new + stats.updated
  return (
    <>
      {done && !!examples.length && (
        <div className="refresh-preview">
          <BindingPreview items={examples.map((id) => lib.byId.get(id))} zoom={0.41} />
        </div>
      )}
      <div className="pair refresh-count">
        <b>{t('{n} of {total}', { n: qty(checked), total: count(total) })}</b>
        <span>{Math.floor((100 * checked) / total)}%</span>
      </div>
      <progress aria-label={t('Books checked')} max={total} value={checked} />
      <dl className="refresh-stats">
        {Object.entries(labels).map(([key, label]) => (
          <div key={key}>
            <dt>{t(label)}</dt>
            <dd>{qty(stats[key])}</dd>
          </div>
        ))}
      </dl>
      {phase === 'running' && (
        <p role="status">{t('Checking local covers. Completed spines are saved as you go.')}</p>
      )}
      {done && (
        <p role="status">
          {saved
            ? t(
                serverMode
                  ? '{spines} saved on your Folio server. Run this again after importing more books.'
                  : '{spines} saved in this browser. Run this again after importing more books.',
                {
                  spines: count(saved, 'spine'),
                }
              )
            : stats.unchanged
              ? t('Your saved spines are up to date.')
              : t(
                  'No usable covers matched. Check that you chose the profile you exported from and quit Logos before trying again.'
                )}
        </p>
      )}
      {phase === 'paused' && (
        <p role="status">
          {t('Completed spines are saved. Resume now or choose the catalogue again later.')}
        </p>
      )}
      {phase !== 'running' && problems.length > 0 && (
        <details>
          <summary>{t('Review {books} without usable artwork', { books: count(problems.length) })}</summary>
          <p>
            {t(
              'These books keep their previous spines. A missing cover has no local image. Folio can read JPEG, PNG and WebP covers up to 8 MB.'
            )}
          </p>
          <ul>
            {problems.map(({ id, status }) => (
              <li key={id}>
                {lib.byId.get(id).title}{' '}
                <small>
                  {t(labels[status])} · {id}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

export function RefreshSpines({ close }) {
  const { lib, artworkReady, photos, workspace, coverSession, addStrips } = useLibrary()
  const total = lib.books.length
  const plan = useMemo(
    () =>
      lib.books
        .filter((book) => !protectedSpine(book, photos, workspace.styles) && !coverSession.manual(book.id))
        .map(({ id }) => ({ id, digest: coverSession.saved.get(id)?.digest })),
    [lib, photos, workspace.styles, coverSession]
  )
  const [run, setRun] = useState(null)
  const current = useRef()
  const pending = useRef()
  useEffect(() => () => current.current?.abort(), [])
  async function start(file) {
    if (current.current) return
    const controller = (current.current = new AbortController())
    const stats = {
      new: 0,
      updated: 0,
      unchanged: 0,
      protected: total - plan.length,
      missing: 0,
      unreadable: 0,
    }
    const state = file ? { file, jobs: plan, stats, problems: [], examples: [] } : pending.current
    const saved = []
    function show(phase, error) {
      setRun({ phase, error, stats: { ...state.stats }, examples: state.examples, problems: state.problems })
    }
    show('running')
    const checked = new Set()
    let error
    try {
      await refreshSpines(state.file, state.jobs, controller.signal, (batch, rows) => {
        saved.push(...rows)
        for (const { id, status, row } of batch) {
          checked.add(id)
          state.stats[status]++
          if (row && state.examples.length < 12) state.examples.push(id)
          if (status === 'missing' || status === 'unreadable') state.problems.push({ id, status })
        }
        show('running')
      })
    } catch (e) {
      if (!controller.signal.aborted) error = e.message || t('Couldn’t finish reading the file. Try again.')
    } finally {
      addStrips(saved)
      current.current = null
    }
    const paused = controller.signal.aborted && checked.size < state.jobs.length
    pending.current = paused ? { ...state, jobs: state.jobs.filter((job) => !checked.has(job.id)) } : null
    show(error ? 'error' : paused ? 'paused' : 'complete', error)
  }
  const phase = run?.phase
  const running = phase === 'running'
  const heading =
    {
      running: t('Refreshing spines…'),
      paused: t('Refresh paused'),
      complete: t('Refresh complete'),
      error: t('Refresh stopped'),
    }[phase] || t('Refresh Spines')
  return (
    <Modal
      label={t('Refresh Spines')}
      panel="refresh-dialog"
      close={() => {
        current.current?.abort()
        close()
      }}
    >
      <div className="refresh-library">
        {t('Full library') + ' ·'} {count(total)}
      </div>
      <h2>{heading}</h2>
      {artworkReady === null ? (
        <p>{t('Checking your saved artwork…')}</p>
      ) : !artworkReady ? (
        <p role="alert" className="error">
          {t(
            'Folio couldn’t open your saved artwork. Allow browser storage and reopen Folio before refreshing.'
          )}
        </p>
      ) : !run ? (
        <ChooseCatalog start={start} plan={plan} total={total} />
      ) : (
        <Progress run={run} total={total} />
      )}
      {run?.error && (
        <p role="alert" className="error">
          {run.error}
        </p>
      )}
      {(run || !plan.length) && (
        <div className="dialog-actions">
          {running ? (
            <button className="btn light" onClick={() => current.current?.abort()}>
              {t('Cancel')}
            </button>
          ) : (
            <>
              {phase === 'error' && (
                <button className="btn light" onClick={() => setRun(null)}>
                  {t('Choose another file')}
                </button>
              )}
              <button className={phase === 'paused' ? 'btn light' : 'btn'} onClick={close}>
                {t('Done')}
              </button>
              {phase === 'paused' && (
                <button className="btn" onClick={() => start()}>
                  <RotateCw /> {t('Resume')}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
