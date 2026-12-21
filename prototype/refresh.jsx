import { useEffect, useMemo, useRef, useState } from 'react'
import { Database, ShieldCheck, RotateCw } from 'lucide-react'
import { count, qty } from './catalogue.js'
import { protectedSpine } from './bindings.jsx'
import { BindingPreview } from './shelves.jsx'
import { Modal, useLibrary } from './ui.jsx'
import { refreshSpines } from './refresh.js'
import './refresh.css'

function ChooseCatalog({ start, plan, total }) {
  const input = useRef()
  const [over, setOver] = useState(false)
  const saved = plan.filter((job) => job.digest).length
  return (
    <>
      <p>
        Use covers saved by Logos to colour the spines in your library. Folio only redraws spines for new or
        changed covers.
      </p>
      <div className="delta">
        <div>
          <strong>{qty(plan.length - saved)}</strong>To match
        </div>
        <div>
          <strong>{qty(saved)}</strong>Saved spines
        </div>
        <div>
          <strong>{qty(total - plan.length)}</strong>Protected
        </div>
      </div>
      <p className="muted">
        Built-in designs, your series choices, photos and manual adjustments stay intact.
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
            <strong>Choose catalog.db</strong>
            <span>Quit Logos first, then click here or drop the file</span>
          </button>
          <details>
            <summary>Where can I find catalog.db?</summary>
            <p>
              <b>Mac</b> · In Finder, press ⇧⌘G and paste
            </p>
            <code>~/Library/Application Support/Logos4/Data/</code>
            <p>
              <b>Windows</b> · In File Explorer, enter
            </p>
            <code>%LOCALAPPDATA%\Logos\Data\</code>
            <p>
              Open your profile folder, then <b>LibraryCatalog</b>. Choose <b>catalog.db</b>. If you have
              several profiles, use the one you exported from.
            </p>
          </details>
          <p className="muted refresh-private">
            <ShieldCheck /> Folio reads the file locally. It never edits the file or contacts Logos during a
            refresh.
          </p>
        </>
      ) : (
        <p>Every book already has a protected design.</p>
      )}
    </>
  )
}

const labels = {
  new: 'New',
  updated: 'Updated',
  unchanged: 'Unchanged',
  protected: 'Protected',
  missing: 'Missing',
  unreadable: 'Unreadable',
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
        <b>
          {qty(checked)} of {count(total)}
        </b>
        <span>{Math.floor((100 * checked) / total)}%</span>
      </div>
      <progress aria-label="Books checked" max={total} value={checked} />
      <dl className="refresh-stats">
        {Object.entries(labels).map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{qty(stats[key])}</dd>
          </div>
        ))}
      </dl>
      {phase === 'running' && (
        <p role="status">Checking local covers. Completed spines are saved as you go.</p>
      )}
      {done && (
        <p role="status">
          {saved
            ? count(saved, 'spine') + ' saved in this browser. Run this again after importing more books.'
            : stats.unchanged
              ? 'Your saved spines are up to date.'
              : 'No usable covers matched. Check that you chose the profile you exported from and quit Logos before trying again.'}
        </p>
      )}
      {phase === 'paused' && (
        <p role="status">Completed spines are saved. Resume now or choose the catalogue again later.</p>
      )}
      {phase !== 'running' && problems.length > 0 && (
        <details>
          <summary>Review {count(problems.length)} without usable artwork</summary>
          <p>
            These books keep their previous spines. A missing cover has no local image. Folio can read JPEG,
            PNG and WebP covers up to 8 MB.
          </p>
          <ul>
            {problems.map(({ id, status }) => (
              <li key={id}>
                {lib.byId.get(id).title}{' '}
                <small>
                  {labels[status]} · {id}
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
      if (!controller.signal.aborted) error = e.message || 'Couldn’t finish reading the file. Try again.'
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
      running: 'Refreshing spines…',
      paused: 'Refresh paused',
      complete: 'Refresh complete',
      error: 'Refresh stopped',
    }[phase] || 'Refresh Spines'
  return (
    <Modal
      label="Refresh Spines"
      panel="refresh-dialog"
      close={() => {
        current.current?.abort()
        close()
      }}
    >
      <div className="refresh-library">Full library · {count(total)}</div>
      <h2>{heading}</h2>
      {artworkReady === null ? (
        <p>Checking your saved artwork…</p>
      ) : !artworkReady ? (
        <p role="alert" className="error">
          Folio couldn’t open your saved artwork. Allow browser storage and reopen Folio before refreshing.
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
              Cancel
            </button>
          ) : (
            <>
              {phase === 'error' && (
                <button className="btn light" onClick={() => setRun(null)}>
                  Choose another file
                </button>
              )}
              <button className={phase === 'paused' ? 'btn light' : 'btn'} onClick={close}>
                Done
              </button>
              {phase === 'paused' && (
                <button className="btn" onClick={() => start()}>
                  <RotateCw /> Resume
                </button>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
