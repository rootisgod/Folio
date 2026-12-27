import { t } from './i18n.js'
import { profile, readPreferences } from './preferences.js'

class ServerError extends Error {
  constructor(reason) {
    super(serverMessage(reason))
    this.reason = reason
  }
}

export function serverMessage(reason) {
  if (reason === 'conflict')
    return t(
      'Your library changed on another device. Reload before editing. Unsaved changes in this tab will be lost.'
    )
  if (reason === 'version') return t('Folio Server has changed. Reload to use the current version.')
  if (reason === 'offline') return t('Can’t reach Folio Server. Check your connection and try again.')
  if (reason === 'capacity')
    return t('A full backup can hold up to 256 MB, including up to 96 MB of catalogue data.')
  return t('Folio Server couldn’t save your changes. Check the connection and available space.')
}

async function request(path, { method = 'GET', headers, body } = {}) {
  if (location.protocol === 'file:') throw new ServerError('offline')
  const response = await fetch('/api/' + path, {
    method,
    body,
    mode: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: { 'X-Folio-Version': document.documentElement.dataset.version, ...headers },
    signal: AbortSignal.timeout(body || path === 'backup' ? 300000 : 30000),
  })
  if (response.status === 304) return null
  if (response.status === 412) throw new ServerError('conflict')
  if (response.status === 409) throw new ServerError('version')
  if (response.status === 413) throw new ServerError('capacity')
  if (!response.ok) throw new ServerError('failed')
  return path === 'backup' ? response.blob() : response.json()
}

const json = (value) => ({ body: JSON.stringify(value), headers: { 'Content-Type': 'application/json' } })
const versions = ({ revision, libraryRevision, artworkRevision }) => ({
  revision,
  libraryRevision,
  artworkRevision,
})

export function createServerStorage() {
  let known = {}
  let target = readPreferences().target === 'desktop' ? 'desktop' : 'web'
  let observer
  let queue = Promise.resolve()
  let pending = 0
  let unsaved
  let failure
  let checking = false
  const blocked = () => failure === 'conflict' || failure === 'version'

  // The only device preferences are Quick open and a hint for the loading screen.
  // Never cache library metadata, shelf names or images in localStorage.
  function remember(workspace) {
    const { language, appearance } = workspace
    target = workspace.target
    try {
      localStorage.setItem(profile, JSON.stringify({ target, language, appearance }))
    } catch {
      // Server saves are independent of browser storage permissions.
    }
  }
  function accept(state) {
    known = versions(state)
    const workspace = { ...state.workspace, target }
    remember(workspace)
    const artwork = state.photos && {
      photos: new Map(state.photos.map(({ id, token }) => [id, '/api/photos/' + token])),
      strips: state.strips,
    }
    return { ...state.library, workspace, artwork }
  }
  function signal() {
    observer?.status(blocked() ? failure : pending ? 'saving' : unsaved ? 'unsaved' : failure || 'saved')
  }
  async function poll() {
    if (checking || pending || unsaved || blocked() || !observer?.ready() || document.hidden) return
    const before = known
    const params = new URLSearchParams({ library: before.libraryRevision, artwork: before.artworkRevision })
    checking = true
    try {
      const state = await request('state?' + params, {
        headers: { 'If-None-Match': '"' + before.revision + '"' },
      })
      // Never apply a late response on top of a local edit or an open review.
      if (before !== known || pending || unsaved || blocked() || !observer?.ready()) return
      failure = null
      if (state) observer.update(accept(state))
    } catch (error) {
      if (before === known && !pending && !blocked())
        failure = error.reason === 'version' ? 'version' : 'offline'
    } finally {
      checking = false
      signal()
    }
  }

  function observe(callbacks) {
    observer = callbacks
    signal()
    const interval = setInterval(poll, 5000)
    const unload = (event) => {
      if (!pending && !unsaved) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', unload)
    window.addEventListener('focus', poll)
    window.addEventListener('online', poll)
    document.addEventListener('visibilitychange', poll)
    return () => {
      observer = undefined
      clearInterval(interval)
      window.removeEventListener('beforeunload', unload)
      window.removeEventListener('focus', poll)
      window.removeEventListener('online', poll)
      document.removeEventListener('visibilitychange', poll)
    }
  }

  // Serialize rapid shelf edits. A revision only advances after SQLite commits.
  // A rejected write can never be replayed over a newer setup from another tab.
  function enqueue(path, options, workspace) {
    // An edit queued while a restore is in flight still describes the old
    // library. It must not be applied on top of the newly restored shelves.
    const libraryRevision = known.libraryRevision
    pending++
    signal()
    const run = async () => {
      try {
        if (known.libraryRevision !== libraryRevision) throw new ServerError('conflict')
        if (blocked() || (unsaved && !workspace)) throw new ServerError(failure)
        const result = await request(path, {
          ...options,
          method: options.method || 'PUT',
          headers: { ...options.headers, 'If-Match': '"' + known.revision + '"' },
        })
        if (path !== 'backup') known = versions(result)
        if (workspace) unsaved = undefined
        failure = null
        return result
      } catch (error) {
        const problem = error instanceof ServerError ? error : new ServerError('offline')
        if (workspace) unsaved = workspace
        // Dialog actions already surface their own errors and retry buttons.
        // Keep a persistent notice for optimistic edits and revision conflicts.
        if (workspace || problem.reason === 'version' || problem.reason === 'conflict')
          failure = problem.reason
        throw problem
      } finally {
        pending--
        signal()
      }
    }
    const result = queue.then(run)
    queue = result.catch(() => {})
    return result
  }
  function saveWorkspace(workspace, change) {
    remember(workspace)
    if (change?.target && Object.keys(change).length === 1) return
    // Optimistic edits stay visible. Keep the complete latest workspace for an explicit retry.
    enqueue('workspace', json(workspace), workspace).catch(() => {})
  }

  return {
    observe,
    retry: async () => {
      if (unsaved) return saveWorkspace(unsaved)
      if (observer?.ready()) return poll()
      // A dialog owns the current data. Check connectivity without replacing its draft.
      const before = known
      try {
        const next = await request('state', { headers: { 'If-None-Match': '"' + known.revision + '"' } })
        if (before === known && !pending && !unsaved && !blocked()) failure = next ? 'conflict' : null
      } catch (error) {
        if (!blocked()) failure = error.reason || 'offline'
      }
      signal()
    },
    reload() {
      // The conflict notice explicitly warns that reloading discards the unsaved edit.
      unsaved = undefined
      location.reload()
    },
    startup: async () => accept(await request('state')),
    saveWorkspace,
    async commitLibrary(library, workspace) {
      await enqueue('library', json({ library, workspace }))
      remember(workspace)
    },
    storeSpine: (id, file) =>
      enqueue('photo', {
        method: file ? 'PUT' : 'DELETE',
        body: file,
        headers: { 'X-Folio-Book': id },
      }),
    saveStrips: (rows) => enqueue('strips', json(rows)),
    async restoreSetup({ source, workspace }) {
      await enqueue('restore', { body: source, headers: { 'Content-Type': 'application/octet-stream' } })
      remember(workspace)
    },
    backup: (_, workspace) =>
      enqueue('backup', { method: 'GET', headers: { 'X-Folio-Target': workspace.target } }),
  }
}
