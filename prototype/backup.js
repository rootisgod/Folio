import { t } from './i18n.js'
import { strToU8, strFromU8, unzipSync, zipSync } from 'fflate'
import { colors, fold } from './catalogue.js'
import { isResourceId as isId } from './metadata.js'
import { validLanguage } from './languages.js'
import { validRule } from './smart.js'
import { stripHeight } from './cover-sampler.js'

const format = 'folio-backup-v1'
const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const photoPath = (index, type) => 'spines/' + index + '.' + extensions[type]
const MiB = 1024 * 1024
export const maxBackup = 256 * MiB
export const maxMetadata = 96 * MiB
export const maxPhoto = 8 * MiB
const stripLength = Math.ceil((stripHeight * 4) / 3) * 4 // RGBA bytes encoded as base64
const isString = (value) => typeof value === 'string'
const isList = (items, valid) => Array.isArray(items) && items.every(valid)
const distinct = (items) => new Set(items).size === items.length
const textFields = [
  'title',
  'original',
  'short',
  'type',
  'edition',
  'rating',
  'communityRating',
  'year',
  'series',
  'license',
  'description',
]
const listFields = ['authors', 'tags', 'community', 'publishers', 'subjects', 'languages']
const optionalDates = ['electronicYear', 'lastUpdated']

export class BackupError extends Error {}

function check(ok) {
  if (!ok) throw new BackupError(t('This Folio backup is incomplete or damaged.'))
}
function checkSize(ok) {
  if (!ok)
    throw new BackupError(t('A full backup can hold up to 256 MB, including up to 96 MB of catalogue data.'))
}
function checkSetup({ format: version, library, workspace, photos, savedAt, dates = {}, strips = [] }) {
  if (version !== format) throw new BackupError(t('This version of Folio cannot open that backup.'))
  check(isString(savedAt) && Number.isFinite(Date.parse(savedAt)))
  checkLibrary(library, false)
  const ids = new Set(library.records.map((book) => book.id))
  check(dates && typeof dates === 'object' && !Array.isArray(dates))
  for (const [id, values] of Object.entries(dates)) {
    check(ids.has(id) && values && typeof values === 'object' && !Array.isArray(values))
    check(Object.entries(values).every(([key, value]) => optionalDates.includes(key) && isString(value)))
  }
  checkWorkspace(workspace)
  // Keep references to titles absent from the current export for future imports.
  check(isList(photos, (p) => isId(p?.id) && isString(p.type) && Object.hasOwn(extensions, p.type)))
  check(distinct(photos.map((p) => p.id)))
  checkStrips(strips)
}

// Browser backups and incoming server writes share the same data contract.
// In memory, optional dates live on the books. Older backups store them separately.
export function checkLibrary(library, inlineDates = true) {
  check(isString(library?.name) && Array.isArray(library.records) && library.records.length)
  const ids = new Set()
  for (const book of library.records) {
    check(isId(book?.id) && !ids.has(book.id))
    ids.add(book.id)
    check(textFields.every((key) => isString(book[key])) && book.title.trim())
    check(listFields.every((key) => isList(book[key], isString)))
    const dates = inlineDates ? optionalDates.filter((key) => Object.hasOwn(book, key)) : []
    check(dates.every((key) => isString(book[key])))
    check(Object.keys(book).length === textFields.length + listFields.length + 1 + dates.length)
  }
  if (library.arrivals !== undefined)
    check(isList(library.arrivals, (id) => ids.has(id)) && distinct(library.arrivals))
}

export function checkWorkspace(workspace) {
  check(['A', 'B', 'C'].includes(workspace?.layout) && ['web', 'desktop'].includes(workspace.target))
  check(typeof workspace.covers === 'boolean' && Number.isFinite(workspace.zoom))
  check(workspace.coverSpines === undefined || typeof workspace.coverSpines === 'boolean')
  check(workspace.appearance === undefined || ['system', 'light', 'dark'].includes(workspace.appearance))
  check(workspace.language === undefined || validLanguage(workspace.language))
  check(workspace.zoom >= 0.7 && workspace.zoom <= 1.4)
  check(workspace.styles && typeof workspace.styles === 'object' && !Array.isArray(workspace.styles))
  const styles = [
    'auto',
    'navy',
    'wine',
    'green',
    'sand',
    'niv',
    'pattern',
    'tyndaleBand',
    'bstWood',
    'bstColour',
  ]
  check(Object.values(workspace.styles).every((style) => styles.includes(style)))
  check(isList(workspace.desk, isId) && distinct(workspace.desk))
  check(Array.isArray(workspace.projects))
  for (const room of workspace.projects) {
    check(isString(room?.id) && /^project-[\w-]+$/.test(room.id))
    check(isString(room.name) && room.name.trim() && room.name.length <= 64)
    check(isString(room.desc) && room.desc.length <= 180 && colors.includes(room.color))
    check(isList(room.ids, isId) && distinct(room.ids))
    if (room.rule !== undefined) check(validRule(room.rule))
  }
  check(
    distinct(workspace.projects.map((p) => p.id)) && distinct(workspace.projects.map((p) => fold(p.name)))
  )
}

export function checkStrips(strips) {
  // A local estimate is exactly one RGBA column and the source image's
  // fingerprint. Never include database files, cover images or online samples.
  check(
    isList(
      strips,
      (row) =>
        isId(row?.id) &&
        Object.keys(row).length === 3 &&
        isString(row.digest) &&
        /^[A-Za-z0-9+/]{43}=$/.test(row.digest) &&
        isString(row.colours) &&
        row.colours.length === stripLength &&
        /^[A-Za-z0-9+/]+$/.test(row.colours)
    )
  )
  check(distinct(strips.map((row) => row.id)))
}

export function portableLibrary({ name, records, arrivals }) {
  // Older readers check the exact keys of each record. They can safely ignore
  // a separate table of optional dates, keyed by the same Logos IDs.
  const dates = Object.create(null)
  const books = records.map((record) => {
    const keys = optionalDates.filter((key) => Object.hasOwn(record, key))
    if (!keys.length) return record
    const book = { ...record }
    dates[book.id] = {}
    for (const key of keys) {
      dates[book.id][key] = book[key]
      delete book[key]
    }
    return book
  })
  return { library: { name, records: books, arrivals }, dates }
}

// Only export the imported metadata. The searchable index and drawings are rebuilt on open.
export async function createBackup(library, workspace, artwork, strips = []) {
  const entries = {}
  const photos = artwork.map(({ id, file }) => ({ id, type: file.type }))
  const setup = {
    format,
    savedAt: new Date().toISOString(),
    ...portableLibrary(library),
    workspace,
    photos,
    strips,
  }
  checkSetup(setup)
  entries['setup.json'] = strToU8(JSON.stringify(setup))
  const size = entries['setup.json'].length
  checkSize(size <= maxMetadata && size + artwork.reduce((n, row) => n + row.file.size, 0) <= maxBackup)
  for (const [i, { file }] of artwork.entries()) {
    check(file.size > 0 && file.size <= maxPhoto)
    entries[photoPath(i, file.type)] = [new Uint8Array(await file.arrayBuffer()), { level: 0 }]
  }
  const zip = zipSync(entries, { level: 3 })
  checkSize(zip.length <= maxBackup)
  return new Blob([zip], { type: 'application/octet-stream' })
}

export async function readBackup(file) {
  checkSize(file.size <= maxBackup)
  const seen = new Set()
  let total = 0
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    // Bound allocation before extraction and accept only Folio's own file names.
    filter({ name, size, originalSize, compression }) {
      check(!seen.has(name) && originalSize > 0)
      seen.add(name)
      if (name === 'setup.json') checkSize(originalSize <= maxMetadata)
      else check(/^spines\/\d+\.(jpg|png|webp)$/.test(name) && originalSize <= maxPhoto)
      check(compression === 8 || (compression === 0 && size === originalSize))
      total += originalSize
      checkSize(total <= maxBackup)
      return true
    },
  })
  check(entries['setup.json'])
  const setup = JSON.parse(strFromU8(entries['setup.json']))
  checkSetup(setup)
  const { library, workspace, photos, savedAt, dates, strips = [] } = setup
  if (dates) for (const book of library.records) Object.assign(book, dates[book.id])
  check(seen.size === photos.length + 1)
  const artwork = photos.map(({ id, type }, index) => {
    const bytes = entries[photoPath(index, type)]
    check(bytes?.length)
    return { id, file: new Blob([bytes], { type }) }
  })
  return { library, workspace, artwork, savedAt, strips }
}

// The original JSON format travels between catalogues without replacing either.
export function createRoomsBackup({ projects, desk }) {
  const content = { format: 'folio-rooms-v1', projects, desk }
  return new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })
}

function checkedIds(ids) {
  check(isList(ids, isId))
  return [...new Set(ids)]
}
function sameRule(a, b) {
  if (!a || !b || a.q !== b.q) return false
  const conditions = (rule) => rule.filters.map(({ field, value }) => JSON.stringify([field, value])).sort()
  return JSON.stringify(conditions(a)) === JSON.stringify(conditions(b))
}
export async function previewRooms(file, workspace) {
  check(file.size <= 12 * MiB)
  const data = JSON.parse(await file.text())
  if (data?.format !== 'folio-rooms-v1' || !Array.isArray(data.projects)) throw Error()
  const projects = [...workspace.projects]
  const desk = [...new Set([...workspace.desk, ...checkedIds(data.desk)])]
  for (const p of data.projects) {
    if (typeof p?.name !== 'string' || !p.name.trim() || p.name.length > 64 || typeof p.desc !== 'string')
      throw Error()
    if (p.rule !== undefined) check(validRule(p.rule))
    let name = p.name.trim()
    const ids = checkedIds(p.ids)
    let index = projects.findIndex((r) => fold(r.name) === fold(name))
    // Only manual shelves can be merged by union. Preserve different rules
    // and manual selections independently when names collide.
    if (index >= 0 && (p.rule || projects[index].rule)) {
      let number = 2
      while (index >= 0) {
        const found = projects[index]
        if (sameRule(found.rule, p.rule)) break
        if (!p.rule && !found.rule && ids.every((id) => found.ids.includes(id))) break
        const suffix = ' (' + number++ + ')'
        name = p.name.trim().slice(0, 64 - suffix.length) + suffix
        index = projects.findIndex((r) => fold(r.name) === fold(name))
      }
      if (index >= 0) continue
    }
    if (index >= 0) {
      const current = projects[index]
      projects[index] = { ...current, ids: [...new Set([...current.ids, ...ids])] }
    } else {
      projects.push({
        id: 'project-' + crypto.randomUUID(),
        name,
        desc: p.desc.slice(0, 180),
        ids,
        ...(p.rule && { rule: p.rule }),
        color: colors.includes(p.color) ? p.color : colors[0],
      })
    }
  }
  return { projects, desk }
}
