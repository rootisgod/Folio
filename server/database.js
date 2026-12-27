import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  BackupError,
  checkLibrary,
  checkStrips,
  checkWorkspace,
  createBackup,
  maxBackup,
  maxMetadata,
  maxPhoto,
  portableLibrary,
  readBackup,
} from '../prototype/backup.js'
import { catalogue } from '../prototype/catalogue.js'
import { isResourceId } from '../prototype/metadata.js'
import { workspaceFrom } from '../prototype/setup.js'
import { resolveProjects } from '../prototype/smart.js'

export class Conflict extends Error {}
export class CapacityError extends Error {}

const application = 0x464f4c49 // FOLI
const bytes = (value) => Buffer.byteLength(JSON.stringify(value))
const parse = (row) => JSON.parse(row.body)

function initialise(db) {
  const { application_id } = db.prepare('PRAGMA application_id').get()
  const { user_version } = db.prepare('PRAGMA user_version').get()
  if (application_id === application && user_version === 1) return
  if (application_id || user_version || db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()) {
    throw Error(
      'Expected an empty file or a supported Folio database. Check the data directory and Folio version.'
    )
  }
  // Keep the large catalogue and image bytes out of frequent revision checks and shelf edits.
  db.exec(`
    PRAGMA application_id = ${application};
    PRAGMA user_version = 1;
    CREATE TABLE state (
      id INTEGER PRIMARY KEY CHECK(id = 1), revision TEXT NOT NULL,
      libraryRevision TEXT NOT NULL, artworkRevision TEXT NOT NULL, workspace TEXT NOT NULL
    ) STRICT;
    CREATE TABLE catalogue (
      id INTEGER PRIMARY KEY CHECK(id = 1), body TEXT NOT NULL, backupBytes INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE photos (
      id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, type TEXT NOT NULL, image BLOB NOT NULL
    ) STRICT;
    CREATE TABLE strips (id TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
  `)
  const rev = randomUUID()
  db.prepare('INSERT INTO state VALUES(1, ?, ?, ?, ?)').run(rev, rev, rev, JSON.stringify(workspaceFrom()))
}

function checkPhoto({ id, type, image }) {
  if (!isResourceId(id) || !image.length || image.length > maxPhoto) throw new BackupError()
  const head = image.subarray(0, 12).toString('hex')
  const valid =
    (type === 'image/jpeg' && head.startsWith('ffd8ff')) ||
    (type === 'image/png' && head.startsWith('89504e470d0a1a0a')) ||
    (type === 'image/webp' && /^52494646.{8}57454250$/.test(head))
  if (!valid) throw new BackupError()
}

function checkCapacity(db) {
  // Keep space for the portable manifest and ZIP headers. Measure the catalogue only on import.
  const { metadata, pictures } = db
    .prepare(
      `
    SELECT COALESCE((SELECT backupBytes FROM catalogue), 0) +
      (SELECT octet_length(workspace) FROM state) +
      (SELECT COALESCE(SUM(octet_length(body) + 1), 0) FROM strips) +
      (SELECT COALESCE(SUM(octet_length(id) + 48), 0) FROM photos) + 256 AS metadata,
      (SELECT COALESCE(SUM(octet_length(image) + 128), 0) FROM photos) AS pictures
  `
    )
    .get()
  if (metadata > maxMetadata || metadata + pictures > maxBackup) throw new CapacityError()
}

// One database holds one reader's setup. All transaction callbacks are synchronous.
// Work involving files, compression and the network happens outside the transaction.
export function openLibrary(filename) {
  const db = new DatabaseSync(filename, { timeout: 5000 })
  function transaction(write, run) {
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN')
    try {
      const result = run()
      db.exec('COMMIT')
      return result
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw error
    }
  }
  try {
    transaction(true, () => initialise(db))
  } catch (error) {
    db.close()
    throw error
  }
  const versions = () => ({
    ...db.prepare('SELECT revision, libraryRevision, artworkRevision FROM state').get(),
  })
  const workspace = () => JSON.parse(db.prepare('SELECT workspace FROM state').get().workspace)
  const library = () => {
    const row = db.prepare('SELECT body FROM catalogue').get()
    return row ? parse(row) : { name: '', records: [] }
  }
  const strips = () => db.prepare('SELECT body FROM strips').all().map(parse)

  function snapshot(known = {}) {
    return transaction(false, () => {
      const current = versions()
      if (known.revision === current.revision) return null
      const result = { ...current, workspace: workspace() }
      if (known.libraryRevision !== current.libraryRevision) result.library = library()
      if (known.artworkRevision !== current.artworkRevision) {
        result.strips = strips()
        result.photos = db.prepare('SELECT id, token FROM photos').all()
      }
      return result
    })
  }

  function save(expected, changes) {
    const { library, workspace, strips, photos, remove, replace } = changes
    if (library) checkLibrary(library)
    if (workspace) checkWorkspace(workspace)
    if (strips) checkStrips(strips)
    if (photos) photos.forEach(checkPhoto)
    if (remove !== undefined && !isResourceId(remove)) throw new BackupError()
    return transaction(true, () => {
      const current = versions()
      if (current.revision !== expected) throw new Conflict()
      const revision = randomUUID()
      if (replace) db.exec('DELETE FROM photos; DELETE FROM strips;')
      if (library) {
        db.prepare('INSERT OR REPLACE INTO catalogue VALUES (1, ?, ?)').run(
          JSON.stringify(library),
          bytes(portableLibrary(library))
        )
        current.libraryRevision = revision
      }
      if (workspace) {
        // Quick open is device-specific. The downloading browser adds its own preference to a backup.
        const stored = workspaceFrom({ ...workspace, target: 'web' })
        db.prepare('UPDATE state SET workspace = ?').run(JSON.stringify(stored))
      }
      if (strips) {
        const insert = db.prepare('INSERT OR REPLACE INTO strips VALUES(?, ?)')
        for (const row of strips) insert.run(row.id, JSON.stringify(row))
      }
      if (remove) db.prepare('DELETE FROM photos WHERE id = ?').run(remove)
      if (photos) {
        const insert = db.prepare('INSERT OR REPLACE INTO photos VALUES(?, ?, ?, ?)')
        for (const { id, type, image } of photos) insert.run(id, randomUUID(), type, image)
      }
      if (photos || remove || strips) current.artworkRevision = revision
      db.prepare('UPDATE state SET revision = ?, libraryRevision = ?, artworkRevision = ?').run(
        revision,
        current.libraryRevision,
        current.artworkRevision
      )
      checkCapacity(db)
      return { ...current, revision }
    })
  }

  async function restore(expected, file) {
    const {
      library,
      workspace: preferences,
      artwork,
      strips,
    } = await readBackup(file).catch(() => {
      throw new BackupError()
    })
    const photos = []
    for (const { id, file } of artwork) {
      photos.push({ id, type: file.type, image: Buffer.from(await file.arrayBuffer()) })
    }
    const settings = { language: workspace().language, ...preferences }
    return save(expected, { library, workspace: settings, photos, strips, replace: true })
  }

  async function backup(expected, target) {
    const stored = transaction(false, () => {
      if (versions().revision !== expected) throw new Conflict()
      const artwork = db
        .prepare('SELECT id, type, image FROM photos')
        .all()
        .map(({ id, type, image }) => ({ id, file: new Blob([image], { type }) }))
      return { library: library(), workspace: workspace(), artwork, strips: strips() }
    })
    const { library: data, workspace: settings, artwork, strips: saved } = stored
    if (!data.records.length) throw new BackupError()
    if (target === 'desktop') settings.target = target
    if (settings.projects.some((project) => project.rule)) {
      const lib = catalogue(data.records, data.arrivals)
      const projects = resolveProjects(settings.projects, lib, settings.desk)
      // Legacy readers can display the resolved matches. On very large libraries the
      // rules alone are sufficient if those extra lists would exceed the backup limit.
      try {
        return await createBackup(data, { ...settings, projects }, artwork, saved)
      } catch (error) {
        if (!(error instanceof BackupError)) throw error
      }
    }
    return createBackup(data, settings, artwork, saved)
  }

  return {
    close: () => db.close(),
    snapshot,
    backup,
    restore,
    photo: (token) => db.prepare('SELECT type, image FROM photos WHERE token = ?').get(token),
    importLibrary(expected, library, workspace) {
      if (!library || !workspace) throw new BackupError()
      return save(expected, { library, workspace })
    },
    saveWorkspace(expected, workspace) {
      if (!workspace) throw new BackupError()
      return save(expected, { workspace })
    },
    saveStrips(expected, strips) {
      if (!strips?.length) throw new BackupError()
      return save(expected, { strips })
    },
    savePhoto: (expected, id, type, image) => save(expected, { photos: [{ id, type, image }] }),
    deletePhoto: (expected, id) => save(expected, { remove: id ?? null }),
  }
}
