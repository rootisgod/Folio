import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { BackupError, createBackup, readBackup } from '../prototype/backup.js'
import { workspaceFrom } from '../prototype/setup.js'
import { Conflict, openLibrary } from '../server/database.js'
import { configuration, requestOrigin } from '../server/config.js'
import { createFolioServer } from '../server/http.js'
import release from '../package.json' with { type: 'json' }

const book = {
  id: 'LLS:ONE',
  title: 'Romans',
  original: 'Romans',
  type: 'Bible Commentary',
  short: '',
  edition: '',
  rating: '4',
  communityRating: '',
  series: 'Study',
  year: '1966',
  authors: ['Reader, Test'],
  tags: ['Gràcia'],
  community: [],
  publishers: [],
  subjects: [],
  languages: ['English'],
  license: '',
  description: 'Private study',
  electronicYear: '2019',
  lastUpdated: '2026',
}
const other = { ...book, id: 'LLS:TWO', title: 'Genesis', original: 'Genesis' }
const library = { name: 'Private.xml', records: [book, other], arrivals: [other.id] }
const workspace = workspaceFrom({
  projects: [
    { id: 'project-1', name: 'Restored', color: '#426857', desc: 'Notes', ids: [book.id, 'LLS:AWAY'] },
    {
      id: 'project-2',
      name: 'Live',
      color: '#426857',
      desc: '',
      rule: { q: 'Romans', filters: [] },
      ids: [],
    },
  ],
  desk: [other.id],
  appearance: 'dark',
  language: 'de',
  covers: false,
  styles: { Study: 'wine' },
})
const strip = {
  id: other.id,
  digest: Buffer.alloc(32, 22).toString('base64'),
  colours: Buffer.alloc(324, 7).toString('base64'),
}
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)

function directory(t) {
  const folder = mkdtempSync(join(tmpdir(), 'folio-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

test('SQLite survives reopening, including new arrivals, shelf definitions, photos and incremental spine colours', async (t) => {
  const file = join(directory(t), 'folio.db')
  let db = openLibrary(file)
  try {
    const blank = db.snapshot()
    assert.equal(blank.library.records.length, 0)
    const first = db.importLibrary(blank.revision, library, workspace)
    assert.equal(db.snapshot(first), null)
    const second = db.savePhoto(first.revision, book.id, 'image/png', png)
    const third = db.saveStrips(second.revision, [strip])
    assert.equal(db.snapshot(second).library, undefined)
    const fourth = db.saveWorkspace(third.revision, { ...workspace, language: 'zh-TW' })
    assert.deepEqual(db.snapshot(third), { ...fourth, workspace: { ...workspace, language: 'zh-TW' } })
    db.close()
    db = openLibrary(file)
    const opened = db.snapshot()
    assert.equal(opened.revision, fourth.revision)
    assert.deepEqual(opened.library, library)
    assert.deepEqual(opened.strips, [strip])
    assert.deepEqual(Buffer.from(db.photo(opened.photos[0].token).image), png)
    const backup = await readBackup(await db.backup(fourth.revision, 'desktop'))
    assert.deepEqual(backup.library, library)
    assert.equal(backup.workspace.target, 'desktop')
    assert.equal(backup.workspace.language, 'zh-TW')
    assert.deepEqual(backup.workspace.projects[1].ids, [book.id])
    assert.equal(backup.workspace.projects[0].ids[1], 'LLS:AWAY')
    assert.deepEqual(backup.strips, [strip])
    assert.deepEqual(Buffer.from(await backup.artwork[0].file.arrayBuffer()), png)
    const current = db.importLibrary(fourth.revision, { ...library, records: [other] }, workspace)
    assert.equal(db.snapshot().photos.length, 1, 'remember missing titles across a later reimport')
    db.deletePhoto(current.revision, book.id)
    assert.equal(db.photo(opened.photos[0].token), undefined)
  } finally {
    db.close()
  }
})

test('SQLite imports and restores original timeline and bare IDs in the catalogue, shelves and artwork', async (t) => {
  const ids = ['{0AF5CA4B-7D90-40FC-B93A-53E7A2CF93CC}', 'LXXSESB', 'CSGNT', 'OPENTEXTGRAPH']
  const records = ids.map((id) => ({ ...book, id }))
  const setup = { ...workspace, desk: ids, projects: [{ ...workspace.projects[0], ids }] }
  const db = openLibrary(join(directory(t), 'folio.db'))
  try {
    const first = db.importLibrary(db.snapshot().revision, { ...library, records, arrivals: ids }, setup)
    const second = db.savePhoto(first.revision, ids[0], 'image/png', png)
    const third = db.saveStrips(second.revision, [{ ...strip, id: ids[1] }])
    const backup = await db.backup(third.revision)
    const changed = db.importLibrary(third.revision, library, workspace)
    await db.restore(changed.revision, backup)
    const restored = db.snapshot()
    assert.deepEqual(restored.library.records, records)
    assert.deepEqual(restored.library.arrivals, ids)
    assert.deepEqual(restored.workspace.desk, ids)
    assert.deepEqual(restored.workspace.projects[0].ids, ids)
    assert.equal(restored.photos[0].id, ids[0])
    assert.deepEqual(restored.strips, [{ ...strip, id: ids[1] }])
  } finally {
    db.close()
  }
})

test('stale edits and restores are rejected even across two server connections or after a restart', async (t) => {
  const file = join(directory(t), 'folio.db')
  const a = openLibrary(file)
  const b = openLibrary(file)
  try {
    const first = a.importLibrary(a.snapshot().revision, library, workspace)
    const file = await b.backup(first.revision)
    const pending = b.restore(first.revision, file)
    const current = a.saveWorkspace(first.revision, { ...workspace, desk: [] })
    await assert.rejects(pending, Conflict)
    await assert.rejects(b.backup(first.revision), Conflict)
    assert.throws(() => b.saveWorkspace(first.revision, workspace), Conflict)
    assert.equal(b.snapshot().revision, current.revision)
    assert.deepEqual(b.snapshot().workspace.desk, [])
    await b.restore(current.revision, file)
    assert.deepEqual(a.snapshot().workspace, workspace)
    assert.throws(() => a.saveWorkspace(first.revision, workspace), Conflict)
  } finally {
    a.close()
    b.close()
  }
})

test('restore validates the full setup, keeps old language preferences, and rolls back a mid-restore database failure', async (t) => {
  const path = join(directory(t), 'folio.db')
  const db = openLibrary(path)
  const fixture = new DatabaseSync(path)
  try {
    const first = db.importLibrary(db.snapshot().revision, library, workspace)
    const second = db.saveStrips(first.revision, [strip])
    db.savePhoto(second.revision, book.id, 'image/png', png)
    const before = db.snapshot()
    const legacy = await createBackup(
      { name: 'Older.xml', records: [book] },
      { ...workspace, language: undefined, desk: [], appearance: undefined },
      []
    )
    await assert.rejects(db.restore(before.revision, new Blob(['invalid'])))
    assert.throws(() => db.saveStrips(before.revision, [{ ...strip, colours: 'invalid' }]), BackupError)
    assert.throws(() => db.savePhoto(before.revision, book.id, 'image/png', Buffer.from('bad')), BackupError)
    assert.throws(() => db.saveWorkspace(before.revision, { ...workspace, desk: ['bad id'] }), BackupError)
    assert.throws(
      () => db.importLibrary(before.revision, { ...library, records: [book, book] }, workspace),
      BackupError
    )
    assert.throws(
      () => db.importLibrary(before.revision, { ...library, arrivals: ['LLS:AWAY'] }, workspace),
      BackupError
    )
    fixture.exec("CREATE TRIGGER fail BEFORE UPDATE ON state BEGIN SELECT RAISE(ABORT, 'test fault'); END")
    await assert.rejects(db.restore(before.revision, legacy), /test fault/)
    assert.deepEqual(db.snapshot(), before)
    assert.deepEqual(Buffer.from(db.photo(before.photos[0].token).image), png)
    fixture.exec('DROP TRIGGER fail')
    await db.restore(before.revision, legacy)
    const restored = db.snapshot()
    assert.equal(restored.library.name, 'Older.xml')
    assert.equal(restored.workspace.language, 'de')
    assert.equal(restored.workspace.appearance, 'system')
    assert.deepEqual(restored.photos, [])
    assert.deepEqual(restored.strips, [])
    assert.deepEqual(restored.workspace.desk, [])
  } finally {
    fixture.close()
    db.close()
  }
})

test('a non-Folio database or newer schema remains untouched', (t) => {
  const path = join(directory(t), 'folio.db')
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE Records (Id INTEGER PRIMARY KEY)')
  db.close()
  const before = readFileSync(path)
  assert.throws(() => openLibrary(path), /supported Folio database/)
  assert.deepEqual(readFileSync(path), before)
  const later = new DatabaseSync(path)
  later.exec('PRAGMA application_id = 0x464f4c49; PRAGMA user_version = 2')
  later.close()
  assert.throws(() => openLibrary(path), /supported Folio database/)
})

test('local defaults, private HTTPS and Docker settings fail closed on unsafe configuration', (t) => {
  const dir = directory(t)
  assert.deepEqual(configuration({}, dir), {
    host: '127.0.0.1',
    port: 4317,
    data: join(dir, 'data'),
    origin: null,
    password: undefined,
    tls: null,
  })
  for (const env of [
    { FOLIO_PORT: '0' },
    { FOLIO_HOST: '0.0.0.0' },
    { FOLIO_PASSWORD: 'short' },
    { FOLIO_HOST: '::', FOLIO_PASSWORD: '  ' },
    { FOLIO_ORIGIN: 'https://library.example' },
    { FOLIO_ORIGIN: 'http://library.example', FOLIO_PASSWORD: 'fixture-password' },
    { FOLIO_ORIGIN: 'https://library.example/path', FOLIO_PASSWORD: 'fixture-password' },
    { FOLIO_TLS_CERT: 'only-one' },
  ])
    assert.throws(() => configuration(env, dir))
  const secret = join(dir, 'password')
  writeFileSync(secret, 'fixture-password\r\n')
  assert.equal(
    configuration({ FOLIO_HOST: '0.0.0.0', FOLIO_PASSWORD_FILE: secret }, dir).password,
    'fixture-password'
  )
  assert.throws(() => configuration({ FOLIO_PASSWORD_FILE: secret, FOLIO_PASSWORD: 'fixture-password' }, dir))
  writeFileSync(join(dir, '.env'), 'FOLIO_PORT=5218\nFOLIO_PASSWORD_FILE=password\n')
  assert.equal(configuration({}, dir).password, 'fixture-password')
  assert.equal(configuration({}, dir).port, 5218)
  assert.equal(configuration({ FOLIO_PORT: '5510' }, dir).port, 5510)
})

test('the private origin must match the host and use TLS directly or through the configured proxy', () => {
  const origin = new URL('https://folio.example:8443')
  const resolve = (host, scheme, config) =>
    requestOrigin({ headers: { host, 'x-forwarded-proto': scheme } }, config)
  for (const host of [
    undefined,
    'other.example',
    'localhost.other.example',
    '127.0.0.1.other.example',
    'folio.example',
  ]) {
    assert.equal(resolve(host, 'https', { origin }), null)
  }
  assert.equal(resolve('localhost:4317', undefined, {}), 'http://localhost:4317')
  assert.equal(resolve(origin.host, 'https', {}), null)
  assert.equal(resolve(origin.host, 'http', { origin }), null)
  assert.equal(resolve(origin.host, 'https', { origin }), origin.origin)
  assert.equal(resolve(origin.host, undefined, { origin, tls: {} }), origin.origin)
  assert.equal(resolve('localhost:8443', undefined, { origin, tls: {} }), null)
})

const versionHeader = { 'X-Folio-Version': release.version }
const password = 'only-a-test-password'
const authorization = 'Basic ' + Buffer.from('folio:' + password).toString('base64')

async function start(t, env = {}) {
  const config = configuration(env, directory(t))
  const db = openLibrary(':memory:')
  const server = createFolioServer(config, db, 'Blank Folio', release.version, '/* cover worker */')
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
    db.close()
  })
  const origin = 'http://127.0.0.1:' + server.address().port
  const request = (path, options) => fetch(origin + path, options)
  const api = (path, options) =>
    request('/api/' + path, {
      ...options,
      headers: { ...versionHeader, origin, ...options?.headers },
    })
  return { api, request, origin }
}

test('password gates the application and the API, with no directory serving or cross-origin writes', async (t) => {
  const { request, api } = await start(t, { FOLIO_PASSWORD: password })
  for (const path of ['/', '/folio-covers.js', '/api/state', '/api/backup', '/api/photos/' + 'a'.repeat(36)]) {
    const response = await request(path)
    assert.equal(response.status, 401)
    assert.match(response.headers.get('www-authenticate'), /Basic realm="Folio"/)
    assert.equal(response.headers.get('cache-control'), 'no-store')
  }
  assert.equal((await request('/', { headers: { authorization: 'Basic failed' } })).status, 401)
  const app = await request('/', { headers: { authorization } })
  assert.equal(await app.text(), 'Blank Folio')
  const worker = await request('/folio-covers.js', { headers: { authorization } })
  assert.match(worker.headers.get('content-type'), /^text\/javascript/)
  assert.equal(await worker.text(), '/* cover worker */')
  assert.match(app.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  for (const path of ['/data/folio.db', '/.env', '/server.js', '/Folio.html', '/package.json']) {
    assert.equal((await request(path, { headers: { authorization } })).status, 404)
  }
  const state = await api('state', { headers: { authorization } })
  const etag = state.headers.get('etag')
  const change = {
    method: 'PUT',
    body: JSON.stringify(workspace),
    headers: { 'If-Match': etag, authorization, 'Content-Type': 'application/json' },
  }
  assert.equal((await request('/api/workspace', change)).status, 403)
  for (const origin of ['null', 'https://other.example']) {
    const response = await api('workspace', { ...change, headers: { ...change.headers, origin } })
    assert.equal(response.status, 403)
    assert.equal(response.headers.get('access-control-allow-origin'), null)
  }
  assert.equal(
    (await api('workspace', { ...change, headers: { ...change.headers, 'X-Folio-Version': '0.0.0' } }))
      .status,
    409
  )
  assert.equal(
    (await api('workspace', { ...change, headers: { ...change.headers, 'Content-Type': 'text/plain' } }))
      .status,
    415
  )
  assert.equal((await api('workspace', change)).status, 200)
  assert.equal((await api('workspace', change)).status, 412)
})

test('the API delivers a consistent .folio download, restores atomically and rejects stale uploads', async (t) => {
  const { api } = await start(t)
  const initial = await api('state')
  const initialEtag = initial.headers.get('etag')
  assert.equal((await api('state', { headers: { 'If-None-Match': initialEtag } })).status, 304)
  assert.equal((await api('workspace', { method: 'PUT' })).status, 428)
  const commit = (path, etag, body, headers) =>
    api(path, {
      method: 'PUT',
      headers: { 'If-Match': etag, 'Content-Type': 'application/json', ...headers },
      body,
    })
  const imported = await commit('library', initialEtag, JSON.stringify({ library, workspace }))
  assert.equal(imported.status, 200)
  const first = await imported.json()
  const photo = await commit('photo', imported.headers.get('etag'), png, {
    'Content-Type': 'image/png',
    'X-Folio-Book': book.id,
  })
  assert.equal(photo.status, 200)
  const colours = await commit('strips', photo.headers.get('etag'), JSON.stringify([strip]))
  const etag = colours.headers.get('etag')
  const changed = await (await api('state?library=' + first.libraryRevision)).json()
  assert.equal(changed.library, undefined)
  assert.deepEqual(changed.strips, [strip])
  const image = await api('photos/' + changed.photos[0].token)
  assert.equal(image.headers.get('content-type'), 'image/png')
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png)
  const download = await api('backup', { headers: { 'If-Match': etag, 'X-Folio-Target': 'desktop' } })
  assert.match(download.headers.get('content-disposition'), /^attachment; filename="Folio-.*\.folio"$/)
  const file = await download.blob()
  const opened = await readBackup(file)
  assert.deepEqual(opened.library, library)
  assert.deepEqual(opened.strips, [strip])
  assert.equal(opened.workspace.target, 'desktop')
  const binary = { 'Content-Type': 'application/octet-stream' }
  assert.equal((await commit('restore', etag, 'bad zip', binary)).status, 400)
  assert.equal((await commit('workspace', etag, '{')).status, 400)
  assert.equal((await commit('restore', initialEtag, file, binary)).status, 412)
  assert.equal((await api('state', { headers: { 'If-None-Match': etag } })).status, 304)
  const removed = await api('photo', {
    method: 'DELETE',
    headers: { 'If-Match': etag, 'X-Folio-Book': book.id },
  })
  assert.equal((await api('photos/' + changed.photos[0].token)).status, 404)
  const restored = await commit('restore', removed.headers.get('etag'), file, binary)
  assert.equal(restored.status, 200)
  const state = await (await api('state')).json()
  assert.deepEqual(state.workspace, workspace)
  assert.deepEqual(state.strips, [strip])
  assert.equal(state.photos.length, 1)
})
