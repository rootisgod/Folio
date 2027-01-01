import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { createBackup, readBackup, createRoomsBackup, previewRooms } from '../prototype/backup.js'
import { catalogue } from '../prototype/catalogue.js'
import { resolveProjects, shelfDefinitions } from '../prototype/smart.js'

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

test('timeline and bare resource IDs survive full backups, dates, artwork and shelf merges verbatim', async () => {
  const ids = [
    '{0AF5CA4B-7D90-40FC-B93A-53E7A2CF93CC}',
    'LXXSESB', 'CSGNT', 'OPENTEXTGRAPH', 'CSGNTSBL', 'afsyntaxgraphs', 'LexhamSGNTGraph',
    'LEXHAMSGNTGRAPHSBL', 'another.code_1-2', 'LLS:1.0.710', 'DB:SYNTAX-CSGNTSBL',
  ]
  const records = ids.map((id) => ({ ...library.records[0], id, lastUpdated: '2026' }))
  const shelves = { ...workspace, desk: ids, projects: [{ ...workspace.projects[0], ids }] }
  const data = { ...library, records, arrivals: ids }
  const photos = [{ id: ids[0], file: new Blob([png], { type: 'image/png' }) }]
  const strips = [{ id: 'LXXSESB', digest: Buffer.alloc(32).toString('base64'), colours: 'A'.repeat(432) }]
  const setup = await readBackup(await createBackup(data, shelves, photos, strips))
  assert.deepEqual(setup.library, data)
  assert.deepEqual(setup.workspace, shelves)
  assert.equal(setup.artwork[0].id, ids[0])
  assert.deepEqual(setup.strips, strips)
  const merged = await previewRooms(createRoomsBackup(shelves), { projects: [], desk: [] })
  assert.deepEqual(merged.projects[0].ids, ids)
  assert.deepEqual(merged.desk, ids)
})

test('invalid resource IDs still fail validation in saved shelves', async () => {
  for (const id of [
    '', 'not an id', 'LLS:', ':invalid', 'A<B', 'A>B', 'A;B', 'A"B', "A'B", 'A/B', 'A?x', 'A#ref',
    'constructor', '__proto__', 'toString', '..', '{}', '{broken', 'CSGNTSBL.lbxclv', 'afsyntaxgraphs/other',
  ]) {
    await assert.rejects(createBackup(library, { ...workspace, desk: [id] }, []))
  }
})

test('cover lookup and estimated spine preferences are independent and optional for older backups', async () => {
  for (const choices of [workspace, { ...workspace, covers: false, coverSpines: true }]) {
    const file = await createBackup(library, choices, [])
    const restored = await readBackup(file)
    assert.deepEqual(restored.workspace, choices)
    assert.deepEqual(restored.artwork, [])
  }
  await assert.rejects(createBackup(library, { ...workspace, coverSpines: 'true' }, []))
})

test('full backups preserve appearance and accept older setups without a preference', async () => {
  for (const appearance of ['light', 'dark', 'system', undefined]) {
    const file = await createBackup(library, { ...workspace, appearance }, [])
    assert.equal((await readBackup(file)).workspace.appearance, appearance)
  }
  await assert.rejects(createBackup(library, { ...workspace, appearance: 'unknown' }, []))
})

test('full backups carry the interface language independently of the book languages', async () => {
  for (const language of ['de', 'zh-TW', 'ko', undefined]) {
    const restored = await readBackup(await createBackup(library, { ...workspace, language }, []))
    assert.equal(restored.workspace.language, language)
    assert.deepEqual(restored.library, library)
  }
  for (const language of ['__proto__', 'toString', 'invalid', ['fr'], 12])
    await assert.rejects(createBackup(library, { ...workspace, language }, []))
})

test('saved local spine colours are optional, bounded and strictly checked during restore', async () => {
  const row = {
    id: 'LLS:ROM',
    colours: Buffer.alloc(324, 125).toString('base64'),
    digest: Buffer.alloc(32, 80).toString('base64'),
  }
  const saved = await createBackup(library, workspace, [], [row])
  const setup = JSON.parse(strFromU8(unzipSync(new Uint8Array(await saved.arrayBuffer()))['setup.json']))
  const repack = () => new Blob([zipSync({ 'setup.json': strToU8(JSON.stringify(setup)) })])
  assert.deepEqual((await readBackup(saved)).strips, [row])
  delete setup.strips
  assert.deepEqual((await readBackup(repack())).strips, [])
  for (const strips of [
    null,
    [row, row],
    [{ ...row, id: 'bad id' }],
    [{ ...row, digest: 'x' }],
    [{ ...row, colours: 'x'.repeat(440) }],
    [{ ...row, colours: '?'.repeat(432) }],
    [{ ...row, image: 'unwanted' }],
  ]) {
    setup.strips = strips
    await assert.rejects(readBackup(repack()))
  }
})

test('full backups preserve optional discovery dates alongside older records', async () => {
  const data = structuredClone(library)
  data.records.push({
    ...library.records[0],
    id: 'LLS:EARLY',
    year: '1884–1885',
    electronicYear: '2014',
    lastUpdated: '2026-06-14T10:22:00Z',
  })
  const file = await createBackup(data, workspace, [])
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()))
  const manifest = JSON.parse(strFromU8(entries['setup.json']))
  assert.deepEqual(Object.keys(manifest.library.records[1]), Object.keys(library.records[0]))
  assert.deepEqual(manifest.dates['LLS:EARLY'], {
    electronicYear: '2014',
    lastUpdated: '2026-06-14T10:22:00Z',
  })
  const restored = await readBackup(file)
  assert.deepEqual(restored.library, data)
  for (const invalid of [
    { 'LLS:MISSING': { lastUpdated: '2022' } },
    { 'LLS:EARLY': { title: 'Other' } },
    null,
  ]) {
    const setup = strToU8(JSON.stringify({ ...manifest, dates: invalid }))
    await assert.rejects(readBackup(new Blob([zipSync({ 'setup.json': setup })])))
  }
  data.records[1].lastUpdated = [2026]
  await assert.rejects(createBackup(data, workspace, []))
  delete data.records[1].lastUpdated
  data.records[1].unknown = 'not a catalogue field'
  await assert.rejects(createBackup(data, workspace, []))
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

const smart = {
  ...workspace.projects[0],
  id: 'project-smart',
  ids: ['LLS:ROM'],
  rule: {
    q: 'Romans',
    filters: [
      { field: 'rooms', value: 'commentaries' },
      { field: 'discovery', value: 'New arrivals' },
    ],
  },
}

test('a full backup restores the latest arrivals and a live rule with a snapshot for older readers', async () => {
  const data = { ...library, arrivals: ['LLS:ROM'] }
  const before = { ...workspace, projects: [smart] }
  const backup = await readBackup(await createBackup(data, before, []))
  assert.deepEqual(backup.library, data)
  assert.deepEqual(backup.workspace, before)
  const saved = shelfDefinitions(backup.workspace.projects)
  assert.deepEqual(saved[0].ids, [])
  assert.deepEqual(resolveProjects(saved, catalogue(data.records, data.arrivals)), [smart])
  assert.deepEqual(resolveProjects(saved, catalogue(data.records))[0].ids, [])
  for (const arrivals of [['LLS:MISSING'], ['LLS:ROM', 'LLS:ROM'], null]) {
    await assert.rejects(createBackup({ ...data, arrivals }, before, []))
  }
  for (const rule of [
    null,
    { q: '', filters: [] },
    { q: 'test', filters: [{ field: 'unknown', value: 'x' }] },
  ]) {
    const broken = { ...before, projects: [{ ...smart, rule }] }
    await assert.rejects(createBackup(data, broken, []))
    await assert.rejects(previewRooms(createRoomsBackup(broken), workspace))
  }
})

test('shelf imports preserve manual and smart shelves with conflicting names, even on a repeated restore', async () => {
  const smartSetup = { ...workspace, projects: [smart] }
  for (const [from, into] of [
    [workspace, smartSetup],
    [smartSetup, workspace],
  ]) {
    const file = createRoomsBackup(from)
    const merged = await previewRooms(file, into)
    assert.deepEqual(merged.projects[0], into.projects[0])
    assert.equal(merged.projects[1].name, smart.name + ' (2)')
    assert.deepEqual(merged.projects[1].rule, from.projects[0].rule)
    assert.deepEqual(merged.projects[1].ids, from.projects[0].ids)
    assert.deepEqual(await previewRooms(file, merged), merged)
  }
  const incoming = (rule) => createRoomsBackup({ projects: [{ ...smart, rule }], desk: [] })
  const merged = await previewRooms(incoming({ ...smart.rule, q: 'Galatians' }), smartSetup)
  assert.equal(merged.projects.length, 2)
  assert.equal(merged.projects[1].rule.q, 'Galatians')
  const reordered = { ...smart.rule, filters: [...smart.rule.filters].reverse() }
  assert.deepEqual(await previewRooms(incoming(reordered), merged), merged)
})
