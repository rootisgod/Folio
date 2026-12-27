import { locale, t, count, qty } from './i18n.js'
import { useRef, useState } from 'react'
import { AlertTriangle, Download, FileArchive, Upload } from 'lucide-react'
import { useLibrary } from './ui.jsx'
import { BackupError, createRoomsBackup, previewRooms, readBackup } from './backup.js'
import { checkSpine } from './imports.js'
import { serverMode, storage } from './storage.js'

function download(file, name) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

export async function previewBackup(file) {
  try {
    const backup = await readBackup(file)
    for (const { file } of backup.artwork) await checkSpine(file)
    return { ...backup, filename: file.name, source: file }
  } catch (error) {
    if (error instanceof BackupError) throw error
    throw Error(t('Choose a complete .folio backup. This file could not be read. Nothing has changed.'))
  }
}

export function ReviewBackup({ backup, cancel }) {
  const { data, restore, workspace: current, photos } = useLibrary()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { workspace, library, artwork, savedAt, strips } = backup
  const replacing = !!(data.records.length || current.projects.length || current.desk.length || photos.size)
  const date = new Date(savedAt).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })
  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await restore(backup)
    } catch (error) {
      setError(
        serverMode
          ? error.message
          : t(
              'Folio couldn’t save the backup. Check browser storage permissions and free space, then try again.'
            )
      )
      setBusy(false)
    }
  }
  return (
    <section className="restore-review" aria-busy={busy}>
      <h2>{t('Restore backup?')}</h2>
      <div className="file-name">
        <FileArchive /> {backup.filename}
      </div>
      <p className="muted">
        {t('Saved {date}', { date })} · {library.name}
      </p>
      <div className="delta">
        <div>
          <strong>{qty(library.records.length)}</strong>
          {library.records.length === 1 ? t('Resource') : t('Resources')}
        </div>
        <div>
          <strong>{qty(workspace.projects.length)}</strong>
          {workspace.projects.length === 1 ? t('Study Shelf') : t('Study Shelves')}
        </div>
        <div>
          <strong>{qty(workspace.desk.length)}</strong>
          {t('On Working Shelf')}
        </div>
        <div>
          <strong>{qty(artwork.length)}</strong>
          {artwork.length === 1 ? t('Photo') : t('Photos')}
        </div>
      </div>
      <p>
        {strips.length
          ? t('Includes your settings and series designs plus {spines}.', {
              spines: count(strips.length, 'saved local spine'),
            })
          : t('Includes your settings and series designs.')}{' '}
        {workspace.covers && t('Online cover lookup will send book IDs to Logos when you inspect a book.')}
      </p>
      {serverMode && (
        <p>
          <b>{t('Changes apply to every device using this server.')}</b>
        </p>
      )}
      {replacing && (
        <p className="notice">
          <AlertTriangle />
          {t(
            'This replaces your library, Study Shelves, Working Shelf, saved spines, photos and settings. Cancel and save a full backup first if you want to keep your current setup.'
          )}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button autoFocus className="btn light" disabled={busy} onClick={cancel}>
          {t('Cancel')}
        </button>
        <button className={replacing ? 'btn danger' : 'btn'} disabled={busy} onClick={confirm}>
          {busy ? t('Restoring…') : replacing ? t('Replace setup') : t('Restore setup')}
        </button>
      </div>
    </section>
  )
}

export function Transfer({ review }) {
  const { data, workspace, modify } = useLibrary()
  const input = useRef()
  const [rooms, setRooms] = useState(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(full) {
    setError('')
    setStatus(full ? t('Preparing your backup…') : '')
    setBusy(true)
    try {
      const date = new Date().toISOString().slice(0, 10)
      if (full) {
        const backup = await storage.backup(data, workspace)
        download(backup, 'Folio-' + date + '.folio')
      } else {
        download(createRoomsBackup(workspace), 'Folio-shelves-' + date + '.json')
      }
      setStatus(full ? t('Full backup download started.') : t('Shelf backup download started.'))
    } catch (e) {
      setStatus('')
      setError(
        serverMode || e instanceof BackupError
          ? e.message
          : t('Couldn’t create a backup. Check browser storage and try again.')
      )
    } finally {
      setBusy(false)
    }
  }
  async function read(file) {
    if (!file) return
    setStatus('')
    setError('')
    setBusy(true)
    const json = /\.json$/i.test(file.name)
    try {
      if (json) setRooms(await previewRooms(file, workspace))
      else review(await previewBackup(file))
    } catch (e) {
      setError(json ? t('Choose a valid Folio shelf backup (.json). Nothing has changed.') : e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="transfer" aria-busy={busy}>
      <b>{t('Backup and restore')}</b>
      {!rooms ? (
        <>
          <p className="muted">
            {t(
              'Save your catalogue, shelves, Smart Shelf rules, settings, local spine colours and photos in one .folio file. Keep it private as it isn’t encrypted.'
            )}
          </p>
          <div className="controls">
            <button className="btn" disabled={busy} onClick={() => save(true)}>
              <Download /> {t('Save full backup')}
            </button>
            <input
              ref={input}
              type="file"
              accept=".folio,.json,application/json"
              hidden
              onChange={(e) => {
                read(e.target.files[0])
                e.target.value = ''
              }}
            />
            <button className="btn light" disabled={busy} onClick={() => input.current.click()}>
              <Upload /> {t('Restore')}
            </button>
          </div>
          <button className="text-btn rooms-backup" disabled={busy} onClick={() => save(false)}>
            {t('Save shelves only')}
          </button>
        </>
      ) : (
        <>
          <p>
            {t(
              'Merge books on Study Shelves with the same name? Different Smart Shelf rules stay separate. You’ll have {shelves} and {books} on your Working Shelf.',
              { shelves: count(rooms.projects.length, 'Study Shelf'), books: count(rooms.desk.length) }
            )}
          </p>
          <div className="controls">
            <button
              className="btn"
              onClick={() => {
                modify(rooms)
                setRooms(null)
                setStatus(t('Study Shelves and Working Shelf merged.'))
              }}
            >
              {t('Merge backup')}
            </button>
            <button className="btn light" onClick={() => setRooms(null)}>
              {t('Cancel')}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {status && (
        <p className="muted" role="status">
          {status}
        </p>
      )}
    </div>
  )
}
