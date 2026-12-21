import { gunzipSync } from 'fflate'
import { shelfDefinitions } from './smart.js'
// Read only metadata. Imported values never become markup, URLs or executable rules.
const ss = 'urn:schemas-microsoft-com:office:spreadsheet'
const key = (text) =>
  text
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase()
const all = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag))
const text = (node) => node?.textContent.trim() || ''
const split = (raw) => [
  ...new Set(
    (raw || '')
      .split(/\s*;\s*/)
      .map((s) => s.trim())
      .filter(Boolean)
  ),
]
export function parseLibrary(xml) {
  if (!xml.trim() || /<!DOCTYPE|<!ENTITY/i.test(xml))
    throw Error('Choose a Logos XML library export without document declarations or external entities.')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (all(doc, 'parsererror').length)
    throw Error('The file contains invalid XML. Export a fresh copy from Logos and try again.')
  const records = new Map()
  let duplicates = 0
  function add(r) {
    const id = (r.resourceid || r.id || r.resid || '').trim()
    const title = r.title || r.logostitle || r.displaytitle
    if (!title && !id) return
    if (!title || !/^[\w.-]+:[\w.:-]+$/.test(id))
      throw Error(
        'A resource is missing its title or valid Logos ID. Your current library is safe. Check the export and try again.'
      )
    if (records.has(id)) duplicates++
    records.set(id, {
      id,
      title,
      original: r.logostitle || title,
      short: r.abbreviatedtitle || r.logosabbreviatedtitle || r.shorttitle || '',
      type: r.resourcetype || r.type || 'Other',
      edition: r.edition || '',
      authors: split(r.authors || r.author),
      tags: split(r.mytags || r.tags || r.mytag),
      community: split(r.communitytags || r.communitytag),
      rating: r.myrating || '',
      communityRating: r.communityrating || '',
      publishers: split(r.publishers || r.publisher),
      year: r.publicationdate || r.pubdate || r.year || '',
      series: r.series || '',
      subjects: split(r.subjects || r.subject),
      languages: split(r.languages || r.language),
      license: r.license || r.licence || '',
      description: r.description || r.summary || '',
      ...(r.electronicpublicationdate && { electronicYear: r.electronicpublicationdate }),
      ...(r.lastupdated && { lastUpdated: r.lastupdated }),
    })
  }
  if (doc.documentElement.localName === 'Workbook') {
    for (const sheet of all(doc, 'Worksheet')) {
      let headers
      for (const row of all(sheet, 'Row')) {
        let col = 0
        const values = []
        for (const cell of row.children) {
          if (cell.localName !== 'Cell') continue
          const index = Number(cell.getAttributeNS(ss, 'Index'))
          if (index > 0) col = index - 1
          if (col > 1024) throw Error('This worksheet does not look like a Logos library export.')
          values[col++] = text(cell.getElementsByTagNameNS('*', 'Data')[0])
        }
        if (!headers) {
          if (values.some((v) => key(v) === 'resourceid')) headers = values.map(key)
          continue
        }
        const rec = {}
        headers.forEach((name, i) => {
          if (name) rec[name] = values[i] || ''
        })
        add(rec)
      }
    }
  } else {
    // Also accept common resource-per-element files, including nested lists.
    const leaf = (node) =>
      node.children.length ? Array.from(node.children, leaf).filter(Boolean).join('; ') : text(node)
    const nodes = Array.from(doc.getElementsByTagName('*')).filter((n) =>
      /^(resource|record|book|item|libraryresource|libraryitem)$/i.test(n.localName)
    )
    for (const node of nodes) {
      const record = {}
      for (const attr of node.attributes) record[key(attr.localName)] = attr.value
      for (const field of node.children) {
        const k = key(field.localName)
        const value = leaf(field) || field.getAttribute('name') || ''
        record[k] = record[k] ? record[k] + '; ' + value : value
      }
      if (record.title || record.logostitle || record.resourceid) add(record)
    }
  }
  if (!records.size)
    throw Error(
      'No book records found. In the Logos Library use Print/Export → Spreadsheet (Excel, etc.) to create an XML file with Resource ID and Title columns.'
    )
  return { records: [...records.values()], duplicates }
}
export function decode(buffer) {
  const signature = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 2))
  return new TextDecoder(
    signature[0] === 255 ? 'utf-16le' : signature[0] === 254 ? 'utf-16be' : 'utf-8'
  ).decode(buffer)
}

const embedded = document.getElementById('library')
export const hosted = document.documentElement.hasAttribute('data-hosted')
export const example = embedded.dataset.name
export const profile = 'folio-prototype-v1-' + (example ? 'personal' : 'blank')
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
      reject(Error('Close any other copies of Folio and try again.'))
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
export async function startup() {
  let warning = ''
  try {
    if (localStorage.getItem(profile + '-imported') || !example) {
      const saved = await storage('catalogue', false, (store) => store.get('latest'))
      if (saved) return { ...saved, warning }
    }
  } catch {
    warning = 'Saved library unavailable in this browser. Changes may last for this session only.'
  }
  const data = embedded.textContent.trim()
  if (!data) return { name: '', records: [], warning }
  const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))
  return { ...parseLibrary(decode(gunzipSync(bytes))), name: example, warning }
}
export async function commitLibrary({ name, records, arrivals }) {
  localStorage.setItem(profile + '-imported', '1')
  await storage('catalogue', true, (store) => store.put({ name, records, arrivals }, 'latest'))
}
export function getArtwork() {
  return storage('artwork', false, (store) => store.getAll())
}
// Keep generated strips separate from both the imported 'latest' snapshot
// and the reader's photos. Older offline copies can still open this profile.
const stripKeys = () => IDBKeyRange.bound('strip:', 'strip:\uffff')
export function getSavedStrips() {
  return storage('catalogue', false, (store) => store.getAll(stripKeys()))
}
function putStrips(store, rows) {
  for (const row of rows) store.put(row, 'strip:' + row.id)
}
export function saveStrips(rows) {
  return storage('catalogue', true, (store) => putStrips(store, rows))
}
export function spineURLs(rows) {
  return new Map(rows.map(({ id, file }) => [id, URL.createObjectURL(file)]))
}
export async function checkSpine(file) {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw Error('Use a PNG, JPEG or WebP image under 8 MB.')
  const photo = new Image()
  photo.src = URL.createObjectURL(file)
  try {
    await photo.decode()
    if (photo.naturalWidth > photo.naturalHeight) throw Error()
  } catch {
    throw Error('Choose a readable, upright image cropped to the spine.')
  } finally {
    URL.revokeObjectURL(photo.src)
  }
}
export async function storeSpine(id, file) {
  if (file) await checkSpine(file)
  await storage('artwork', true, (store) => (file ? store.put({ id, file }, id) : store.delete(id)))
}

// Keep the current profile until the new catalogue and every photo have been written.
// If browser settings cannot be saved, abort both IndexedDB stores together.
export async function restoreSetup({ library, workspace, artwork, strips = [] }) {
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
