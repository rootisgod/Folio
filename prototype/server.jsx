import { useEffect, useRef, useState } from 'react'
import { Database, RefreshCw, TriangleAlert } from 'lucide-react'
import { t } from './i18n.js'
import { serverMode, storage } from './storage.js'
import { serverMessage } from './server-storage.js'

export function useServerChanges(sample, busy, update) {
  const [status, setStatus] = useState('saved')
  const current = useRef()
  current.current = { busy, update }
  useEffect(() => {
    if (!serverMode || sample) return
    return storage.observe({
      ready: () => !current.current.busy,
      update: (snapshot) => current.current.update(snapshot),
      status: setStatus,
    })
  }, [sample])
  return status
}

export function ServerBadge({ status }) {
  const label = status === 'saving' ? t('Saving…') : t('Folio Server')
  return (
    <span className="server-badge" role="status">
      {status === 'saving' ? <RefreshCw /> : <Database />} <span>{label}</span>
    </span>
  )
}

const reload = () => location.reload()

export function ServerNotice({ status }) {
  if (status === 'saved' || status === 'saving') return null
  const stale = status === 'conflict' || status === 'version'
  return (
    <div role="alert" className="server-notice">
      <TriangleAlert />
      <span>
        {status === 'unsaved'
          ? t('Changes haven’t been saved to Folio Server. Keep this tab open and try again.')
          : serverMessage(status)}
      </span>
      <button className="btn light" onClick={stale ? storage.reload : storage.retry}>
        {stale ? t('Reload') : t('Try again')}
      </button>
    </div>
  )
}

export function ServerUnavailable() {
  return (
    <main className="landing">
      <div className="welcome-box" role="alert">
        <h2>{t('Folio Server')}</h2>
        <p>
          {location.protocol === 'file:'
            ? t('Start Folio Server and open the address shown in the terminal.')
            : serverMessage('offline')}
        </p>
        {location.protocol !== 'file:' && (
          <button className="btn" onClick={reload}>
            {t('Try again')}
          </button>
        )}
      </div>
    </main>
  )
}
