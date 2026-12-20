import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { createBackup, readBackup, createRoomsBackup, previewRooms } from '../prototype/backup.js'

const library = {
  name: 'Study library.xml',
  records: [
    {
      id: 'LLS:ROM',
      title: 'Romans – a reader’s copy',
      original: 'Romans',
      short: 'Rom',
      type: 'Bible Commentary',
      edition: 'Logos',
      authors: ['Reader, Sam'],
      tags: ['Sermon prep'],
      community: [],
      rating: '5',
      communityRating: '',
      publishers: ['IVP'],
      year: '2022',
      series: 'Tyndale Commentaries',
      subjects: ['Bible. N.T. Romans'],
      languages: ['English'],
      license: 'Permanent',
      description: 'Study notes',
    },
  ],
}
const workspace = {
  projects: [
    {
      id: 'project-4bc8794c-f612-40ca-b05f-d43c1bcf74de',
      name: 'Grace & faith',
      desc: 'Sunday series',
      color: '#426857',
      ids: ['LLS:ROM', 'LLS:CURRENTLY-MISSING'],
    },
  ],
  desk: ['LLS:ROM'],
  styles: { 'Tyndale Commentaries': 'pattern' },
  zoom: 1.2,
  covers: true,
  layout: 'C',
  target: 'desktop',
}
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
)

test('one file carries the catalogue, Study Shelves, missing references, Working Shelf, preferences and original spine bytes', async () => {
  const photo = new Blob([png], { type: 'image/png' })
  const file = await createBackup(library, workspace, [{ id: 'LLS:ROM', file: photo }])
  const restored = await readBackup(new File([file], 'Saved setup.folio'))
  assert.deepEqual(restored.library, library)
  assert.deepEqual(restored.workspace, workspace)
  assert.equal(restored.artwork.length, 1)
  assert.equal(restored.artwork[0].id, 'LLS:ROM')
  assert.equal(restored.artwork[0].file.type, 'image/png')
  assert.deepEqual(Buffer.from(await restored.artwork[0].file.arrayBuffer()), png)
  assert.ok(Number.isFinite(Date.parse(restored.savedAt)))
})

test('a restore preview refuses incomplete photos and damaged or unsupported setups', async () => {
  const saved = await createBackup(library, workspace, [
    { id: 'LLS:ROM', file: new Blob([png], { type: 'image/png' }) },
  ])
  const entries = unzipSync(new Uint8Array(await saved.arrayBuffer()))
  const manifest = entries['setup.json']
  const archive = (files) => new Blob([zipSync(files)])
  await assert.rejects(readBackup(archive({ 'setup.json': manifest })))
  await assert.rejects(readBackup(saved.slice(0, saved.size - 24)))
  for (const breakSetup of [
    (s) => (s.format = 'folio-backup-v2'),
    (s) => (s.library.records[0].authors = 'Unknown'),
    (s) => s.library.records.push(s.library.records[0]),
    (s) => (s.workspace.projects[0].ids = ['bad id']),
    (s) => (s.workspace.zoom = 0),
    (s) => (s.workspace.layout = 'unknown'),
    (s) => (s.photos[0].type = 'image/svg+xml'),
  ]) {
    const setup = JSON.parse(strFromU8(manifest))
    breakSetup(setup)
    await assert.rejects(readBackup(archive({ ...entries, 'setup.json': strToU8(JSON.stringify(setup)) })))
  }
})

test('shelves-only backups merge into the current setup without changing existing work or preferences', async () => {
  const before = structuredClone(workspace)
  const olderFile = new Blob([
    JSON.stringify({
      format: 'folio-rooms-v1',
      desk: ['LLS:ROM', 'LLS:ACTS'],
      projects: [
        { name: 'Grace & FAITH', color: '#944c43', desc: 'Old wording', ids: ['LLS:ACTS', 'LLS:ROM'] },
        { name: 'Advent', color: '#944c43', desc: 'Christmas', ids: ['LLS:LUKE'] },
      ],
    }),
  ])
  const changes = await previewRooms(olderFile, workspace)
  assert.deepEqual(workspace, before)
  assert.deepEqual(Object.keys(changes).sort(), ['desk', 'projects'])
  assert.deepEqual(changes.desk, ['LLS:ROM', 'LLS:ACTS'])
  assert.deepEqual(changes.projects[0], {
    ...workspace.projects[0],
    ids: ['LLS:ROM', 'LLS:CURRENTLY-MISSING', 'LLS:ACTS'],
  })
  assert.equal(changes.projects[1].name, 'Advent')
  const roomsFile = createRoomsBackup(workspace)
  assert.deepEqual(Object.keys(JSON.parse(await roomsFile.text())).sort(), ['desk', 'format', 'projects'])
  assert.deepEqual(await previewRooms(roomsFile, { ...workspace, ...changes }), changes)
  await assert.rejects(previewRooms(new Blob(['{}']), workspace))
})
