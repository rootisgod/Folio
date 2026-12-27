import assert from 'node:assert/strict'
import test from 'node:test'
import { catalogue, discover, matchBooks, scripture } from '../prototype/catalogue.js'
import { compare, coverage } from '../prototype/library.js'
import { ruleFromView, smartBooks, validRule, resolveProjects } from '../prototype/smart.js'
import { sampleLibrary } from '../prototype/sample.js'

const book = (id, extra = {}) => ({
  id: 'LLS:' + id,
  title: id,
  type: 'Bible Commentary',
  series: 'Studies on the Bible',
  authors: ['Writer, Lee'],
  subjects: [],
  tags: [],
  languages: [],
  community: [],
  publishers: [],
  year: '',
  ...extra,
})
const sorted = (books) => books.map((b) => b.id).sort()
const example = ['Genesis', 'Exodus', 'Romans', 'James'].map((name) => book(name))
const all = { place: 'all', group: 'all', focus: '', filters: {}, q: '' }

test('sample books have independent IDs and demonstrate each section, both new discoveries and the map', () => {
  const { records, arrivals, workspace } = sampleLibrary()
  const lib = catalogue(records, arrivals)
  assert.ok(records.length >= 100 && lib.byId.size === records.length)
  assert.ok(records.every((b) => b.id.startsWith('SAMPLE:')))
  assert.ok(Object.values(lib.roomBooks).every((shelf) => shelf.length))
  for (const label of ['New arrivals', 'Forgotten corners']) {
    assert.ok(matchBooks(lib.books, '', { discovery: label }).length)
  }
  const counts = [...coverage(lib.books).counts.values()]
  assert.equal(Math.min(...counts), 0)
  assert.ok(Math.max(...counts) > 1)
  const projects = resolveProjects(workspace.projects, lib)
  assert.ok(projects.some((p) => p.rule) && projects.some((p) => !p.rule))
  assert.ok(projects.every((p) => p.ids.length && p.ids.every((id) => lib.byId.has(id))))
})

test('Forgotten corners reaches titles the other catalogue discoveries miss, before filters', () => {
  const { books } = catalogue([...example, book('Psalms', { year: '1800' })])
  const matches = matchBooks(books, '', { discovery: 'Forgotten corners' })
  assert.deepEqual(sorted(matches), sorted(example))
  assert.deepEqual(sorted(discover(matches.slice(0, 1), [])[0].books), sorted(matches.slice(0, 1)))
  assert.ok(books.every((b) => b.discovery.length))
  assert.ok(!books.find((b) => b.year).discovery.includes('Forgotten corners'))
})

test('the first import is a baseline, and only IDs new to the last import are new arrivals', () => {
  const next = [example[0], { ...example[1], title: 'A new title' }, example[2], book('Luke')]
  assert.deepEqual(compare([], example).arrivals, [])
  assert.deepEqual(compare(example, next), { added: 1, removed: 1, updated: 1, arrivals: ['LLS:Luke'] })
  assert.deepEqual(compare(next, next).arrivals, [])
  const { books } = catalogue(next, compare(example, next).arrivals)
  const groups = discover(books, [], 8, 12)
  assert.equal(groups[0].label, 'New arrivals')
  assert.deepEqual(sorted(groups[0].books), ['LLS:Luke'])
  assert.ok(!groups[0].books[0].discovery.includes('Forgotten corners'))
  assert.deepEqual(sorted(matchBooks(books, '', { discovery: 'New arrivals' })), ['LLS:Luke'])
})

test('Commentaries recognise localised resource types without rewriting them or guessing from titles', () => {
  const types = [
    'Bible Commentary', 'Commentary', 'Textual Commentary', 'Kommentar', 'Bibelkommentar',
    'Bibel-Kommentar', 'BIBELKOMMENTARE', 'Kommentar zum Neuen Testament',
    'Comentario bíblico', 'Comentário Bíblico', 'Commentaire biblique', 'Commentario biblico',
    'Bijbelcommentaar', '성경 주석', '圣经注释', '聖經註釋', 'Kurzkommentar', 'BibleCommentary',
  ]
  const target = types.map((type, i) => book('C' + i, { type, languages: ['English'] }))
  const lib = catalogue([
    ...target,
    book('GUIDE', {
      title: 'A guide to commentaries', type: 'Monographie', series: 'Bibelkommentar',
      subjects: ['Kommentar'], tags: ['Commentary'], languages: ['Deutsch'],
    }),
    book('NOTES', { title: 'Kommentar', type: 'Other' }),
    book('BIBLE', { title: 'Bibel mit Kommentaren', type: 'Studienbibel' }),
  ])
  assert.deepEqual(sorted(lib.roomBooks.commentaries), sorted(target))
  for (const { id, type } of target) assert.equal(lib.byId.get(id).type, type)
  assert.deepEqual(sorted(matchBooks(lib.books, '', { type: 'Kommentar' })), ['LLS:C3'])
  const rule = ruleFromView({ ...all, place: 'commentaries' })
  assert.deepEqual(sorted(smartBooks(lib, rule)), sorted(target))
})

test('the map and Discover use the same commentary types as the library section', () => {
  const { books } = catalogue([
    book('John', { type: 'Bibelkommentar', community: ['Commentary-Pastoral'] }),
    book('Other', { type: 'Kommentar' }),
    book('Guide', { type: 'Monographie' }),
  ])
  const { counts, mapped, unassigned } = coverage(books)
  assert.equal(counts.get('John'), 1)
  assert.equal(mapped, 1)
  assert.equal(unassigned, 1)
  assert.deepEqual(sorted(matchBooks(books, '', { discovery: 'Pastoral commentaries' })), ['LLS:John'])
  assert.deepEqual(sorted(matchBooks(books, '', { discovery: 'Beyond the commentary' })), ['LLS:Guide'])
})

test('the Library map recognises German commentary titles and gives explicit Bible subjects priority', () => {
  const cases = [
    ['Der Römerbrief', ['Romans']],
    ['Kommentar zum Matthäusevangelium', ['Matthew']],
    ['1. Mose 1–11', ['Genesis']],
    ['1. Korintherbrief', ['1 Corinthians']],
    ['1. und 2. Petrusbrief', ['1 Peter', '2 Peter']],
    ['Die Offenbarung des Johannes', ['Revelation']],
    ['Matthäus–Lukas', ['Matthew', 'Mark', 'Luke']],
    ['Ein Kommentar', ['Psalms'], ['Bibel. A.T. Psalmen--Kommentare']],
    ['Der Römerbrief', ['Galatians'], ['Bibel. N.T. Galaterbrief']],
    ['Der Römerbrief', ['Acts'], ['Bible. N.T. Acts']],
    ['Die ganze Bibel', []],
  ]
  const records = cases.map(([title, , subjects = []], i) => book('DE' + i, { title, subjects, type: 'Kommentar' }))
  const lib = catalogue([...records, book('BIO', { title: 'Johannes Calvin', type: 'Biographie' })])
  cases.forEach(([title, expected], i) =>
    assert.deepEqual(lib.byId.get('LLS:DE' + i).scriptures, expected, title)
  )
  assert.deepEqual(lib.byId.get('LLS:BIO').scriptures, [])
  assert.equal(coverage(lib.books).counts.get('Romans'), 1)
})

test('Library map counts distinct commentary resources for each named book and includes all zeroes', () => {
  const { books } = catalogue([
    book('Romans'),
    book('Paul', { subjects: ['Bible. N.T. Romans', 'Bible. N.T. Galatians', 'Bible. N.T. Romans'] }),
    book('Romans devotional', { type: 'Devotional' }),
    book('The complete study companion'),
  ])
  const { counts, mapped, unassigned } = coverage(books)
  assert.deepEqual([...counts.keys()], scripture)
  assert.equal(counts.size, 66)
  assert.equal(counts.get('Romans'), 2)
  assert.equal(counts.get('Galatians'), 1)
  assert.equal(counts.get('Genesis'), 0)
  assert.equal(mapped, 2)
  assert.equal(unassigned, 1)
})

test('the map and Bible book view share titles with ranges, but explicit subjects have priority', () => {
  const { books } = catalogue([
    book('Matthew–Luke'),
    book('Genesis 1–15'),
    book('1–3 John'),
    book('1, 2 Samuel'),
    book('Romans–Galatians', { subjects: ['Bible. N.T. Romans'] }),
  ])
  const named = (title) => books.find((b) => b.title === title).scriptures
  assert.deepEqual(named('Matthew–Luke'), ['Matthew', 'Mark', 'Luke'])
  assert.deepEqual(named('Genesis 1–15'), ['Genesis'])
  assert.deepEqual(named('1–3 John'), ['1 John', '2 John', '3 John'])
  assert.deepEqual(named('1, 2 Samuel'), ['1 Samuel', '2 Samuel'])
  assert.deepEqual(named('Romans–Galatians'), ['Romans'])
})

test('Smart Shelves keep the library section, query, selected group and filters across catalogue updates', () => {
  const rule = ruleFromView({
    ...all,
    place: 'commentaries',
    group: 'scriptures',
    focus: 'Romans',
    filters: { publishers: 'Folio Press', tags: '' },
    q: 'grace',
    shuffle: 8,
    page: 7,
    context: true,
    locate: 'LLS:old',
  })
  const target = book('SERMON', { title: 'Grace in Romans', publishers: ['Folio Press'] })
  const records = [
    target,
    { ...target, id: 'LLS:other', type: 'Monograph' },
    book('Grace in James', { publishers: target.publishers }),
    book('Romans', { publishers: target.publishers }),
    book('Grace in Romans elsewhere', { publishers: ['Other Press'] }),
  ]
  assert.ok(validRule(rule))
  const first = catalogue(records)
  assert.deepEqual(sorted(smartBooks(first, rule)), [target.id])
  const second = catalogue([
    { ...target, id: 'LLS:new' },
    { ...target, title: 'Law in Romans' },
  ])
  const shelves = [{ ids: [target.id], rule }, { ids: [target.id] }]
  assert.deepEqual(
    resolveProjects(shelves, second).map((p) => p.ids),
    [['LLS:new'], [target.id]]
  )
  assert.deepEqual(shelves[0].ids, [target.id])
  assert.ok(!ruleFromView(all))
  assert.ok(!ruleFromView({ ...all, place: 'desk', q: 'sample' }))
})

test('smart discoveries resolve against the current export, including empty matches and working shelf suggestions', () => {
  const lib = catalogue(example, ['LLS:Exodus'])
  const make = (focus) => ruleFromView({ ...all, group: 'discovery', focus })
  const arrivals = make('New arrivals')
  assert.deepEqual(sorted(smartBooks(lib, arrivals)), ['LLS:Exodus'])
  assert.deepEqual(smartBooks(catalogue(example), arrivals), [])
  assert.deepEqual(sorted(smartBooks(lib, make('Related to your Working Shelf'), ['LLS:Exodus'])), [
    'LLS:Genesis',
    'LLS:James',
    'LLS:Romans',
  ])
  assert.deepEqual(sorted(smartBooks(lib, make('Forgotten corners'))), [
    'LLS:Genesis',
    'LLS:James',
    'LLS:Romans',
  ])
  for (const invalid of [
    null,
    {},
    { q: '', filters: [] },
    { q: 'a', filters: [{ field: '__proto__', value: 'x' }] },
    { q: {}, filters: [] },
  ]) {
    assert.equal(validRule(invalid), false)
  }
})
