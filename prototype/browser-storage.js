import { count, t } from './i18n.js'
import { gunzipSync } from 'fflate'
import { shelfDefinitions } from './smart.js'
import { profile } from './preferences.js'
import { parseLibrary, decode, spineURLs, checkImageFile } from './imports.js'
import { sampleCover, stripHeight } from './cover-sampler.js'
import { createBackup } from './backup.js'

async function transaction(buckets, write, action) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(profile, 2)
    let blocked = false
    request.onupgradeneeded = () => {
      const db = request.result
      for (const name of ['catalogue', 'artwork'])
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(Error(t('Close any other copies of Folio and try again.')))
    }
    request.onsuccess = () => {
      const db = request.result
      // An open request can finish after the user has already been told the operation failed.
      if (blocked) return db.close()
      db.onversionchange = () => db.close()
      const tx = db.transaction(buckets, write ? 'readwrite' : 'readonly')
      let job
      tx.oncomplete = () => {
        db.close()
        resolve(job?.result)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
      try {
        job = action(tx)
      } catch (error) {
        tx.abort()
        reject(error)
      }
    }
  })
}
function storage(bucket, write, action) {
  return transaction(bucket, write, (tx) => action(tx.objectStore(bucket)))
}
async function startup() {
  const embedded = document.getElementById('library')
  const example = embedded.dataset.name
  let warning = ''
  try {
    if (localStorage.getItem(profile + '-imported') || !example) {
      const saved = await storage('catalogue', false, (store) => store.get('latest'))
      if (saved) return { ...saved, warning }
    }
  } catch {
    warning = t('Saved library unavailable in this browser. Changes may last for this session only.')
  }
  const data = embedded.textContent.trim()
  if (!data) return { name: '', records: [], warning }
  const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))
  const { records, skipped } = parseLibrary(decode(gunzipSync(bytes)))
  if (skipped.length) {
    warning = [
      warning,
      t('Skipped {rows} in the embedded library. {issue}', {
        rows: count(skipped.length, 'row'),
        issue: skipped[0],
      }),
    ]
      .filter(Boolean)
      .join(' ')
  }
  return { records, name: example, warning }
}
async function commitLibrary({ name, records, arrivals }) {
  localStorage.setItem(profile + '-imported', '1')
  await storage('catalogue', true, (store) => store.put({ name, records, arrivals }, 'latest'))
}
function getArtwork() {
  return storage('artwork', false, (store) => store.getAll())
}
// Keep generated strips separate from both the imported 'latest' snapshot
// and the reader's photos. Older offline copies can still open this profile.
const stripKeys = () => IDBKeyRange.bound('strip:', 'strip:\uffff')
function getSavedStrips() {
  return storage('catalogue', false, (store) => store.getAll(stripKeys()))
}
function putStrips(store, rows) {
  for (const row of rows) store.put(row, 'strip:' + row.id)
}
function saveStrips(rows) {
  return storage('catalogue', true, (store) => putStrips(store, rows))
}
async function storeSpine(id, file) {
  await storage('artwork', true, (store) => (file ? store.put({ id, file }, id) : store.delete(id)))
}

// Reader-selected front covers stay on this device, outside the backup and
// spine-photo stores. Keep a small preview and its colours, never the source file.
async function frontCover(id, file) {
  checkImageFile(file)
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap || bitmap.width <= 10 || bitmap.height <= 10) {
    bitmap?.close()
    throw Error(t('Choose a readable front cover image.'))
  }
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 480 / bitmap.width, 720 / bitmap.height)
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  try {
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#f8f6f0'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
  const preview = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
  const strip = sampleCover(canvas)
  if (!preview || !strip) throw Error(t('Unable to save this image. Check browser storage.'))
  const pixels = strip.canvas.getContext('2d').getImageData(0, 0, 1, stripHeight).data
  return { id, file: preview, colours: btoa(String.fromCharCode(...pixels)), position: null }
}
async function storeCover(id, file) {
  const row = file && (await frontCover(id, file))
  const key = 'cover:' + id
  await storage('catalogue', true, (store) => (row ? store.put(row, key) : store.delete(key)))
  return row
}

// Keep the current profile until the new catalogue and every photo have been written.
// If browser settings cannot be saved, abort both IndexedDB stores together.
async function restoreSetup({ library, workspace, artwork, strips = [] }) {
  const next = JSON.stringify({ ...workspace, projects: shelfDefinitions(workspace.projects) })
  const imported = profile + '-imported'
  await transaction(['catalogue', 'artwork'], true, (tx) => {
    const images = tx.objectStore('artwork')
    images.clear()
    for (const row of artwork) images.put(row, row.id)
    const catalogue = tx.objectStore('catalogue')
    catalogue.delete(stripKeys())
    putStrips(catalogue, strips)
    const last = catalogue.put(library, 'latest')
    last.onsuccess = () => {
      try {
        const before = localStorage.getItem(profile)
        const flag = localStorage.getItem(imported)
        // A transaction can still fail at commit, for instance if the disk is full.
        tx.addEventListener('abort', () => {
          for (const [key, value] of [
            [profile, before],
            [imported, flag],
          ]) {
            if (value === null) localStorage.removeItem(key)
            else localStorage.setItem(key, value)
          }
        })
        localStorage.setItem(imported, '1')
        localStorage.setItem(profile, next)
      } catch {
        tx.abort()
      }
    }
  })
}

function saveWorkspace(workspace) {
  localStorage.setItem(profile, JSON.stringify(workspace))
}

async function readArtwork() {
  const [rows, strips, covers] = await Promise.all([
    getArtwork(),
    getSavedStrips(),
    storage('catalogue', false, (store) => store.getAll(IDBKeyRange.bound('cover:', 'cover:\uffff'))),
  ])
  return { photos: spineURLs(rows), strips, covers: new Map(covers.map((cover) => [cover.id, cover])) }
}

async function backup(data, workspace) {
  return createBackup(data, workspace, await getArtwork(), await getSavedStrips())
}

export const browserStorage = {
  startup,
  saveWorkspace,
  commitLibrary,
  readArtwork,
  storeSpine,
  storeCover,
  saveStrips,
  restoreSetup,
  backup,
}
