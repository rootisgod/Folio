import { msg } from './languages.js'
import { openCatalog } from './local-catalog.js'

let catalog
let queue
let cursor = 0

async function fingerprint(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return btoa(String.fromCharCode(...hash))
}

// Send one bounded batch at a time. The next request comes only after the
// viewer has decoded this batch and committed its strips to browser storage.
self.onmessage = async ({ data }) => {
  try {
    if (data) {
      const { file, jobs } = data
      if (!self.crypto?.subtle) {
        self.postMessage({
          error: msg('Open Folio over HTTPS or use the offline HTML file to refresh spines.'),
        })
        return
      }
      catalog = await openCatalog(file, new Set(jobs.map(({ id }) => id.toUpperCase())))
      queue = jobs.map((job) => ({ ...job, entry: catalog.index.get(job.id.toUpperCase()) }))
      queue.sort((a, b) => Number(a.entry?.key ?? Infinity) - Number(b.entry?.key ?? Infinity))
    }
    const batch = []
    const transfer = []
    let size = 0
    while (cursor < queue.length && batch.length < 16 && size < 2 * 1024 * 1024) {
      const { id, entry, digest: previous } = queue[cursor++]
      if (!entry) {
        batch.push({ id, status: 'missing' })
      } else if (entry.size > 8 * 1024 * 1024) {
        batch.push({ id, status: 'unreadable' })
      } else {
        const bytes = catalog.read(entry)
        const digest = await fingerprint(bytes)
        if (digest === previous) batch.push({ id, status: 'unchanged' })
        else {
          batch.push({ id, digest, bytes, status: previous ? 'updated' : 'new' })
          transfer.push(bytes.buffer)
          size += bytes.length
        }
      }
    }
    const done = cursor >= queue.length
    if (done) catalog.close()
    self.postMessage({ batch, done }, transfer)
  } catch {
    self.postMessage({
      error: msg(
        'Couldn’t read that catalogue. Quit Logos, then choose catalog.db inside LibraryCatalog. An XML export or a journal file won’t work here.'
      ),
    })
  }
}
