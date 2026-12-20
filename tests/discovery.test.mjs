import assert from 'node:assert/strict'
import test from 'node:test'
import {
  catalogue,
  discover,
  discoveryInfo,
  discoveryLabel,
  deskShelf,
  matchBooks,
  related,
} from '../prototype/catalogue.js'

function library(...rows) {
  return catalogue(
    rows.map((row, i) => ({
      id: 'LLS:' + i,
      title: 'Title ' + i,
      type: 'Monograph',
      authors: [],
      subjects: [],
      publishers: [],
      tags: [],
      community: [],
      languages: [],
      ...row,
    }))
  ).books
}

const shelf = (groups, label) => groups.find((g) => g.label === label)?.books || []
const ids = (groups, label) =>
  shelf(groups, label)
    .map((b) => b.id)
    .sort()

test('date ranges use their first year, unknown dates are skipped and updates use the snapshot', () => {
  const groups = discover(
    library(
      { year: '1884–1885', electronicYear: '1984', lastUpdated: '2021-02-01T12:00:00Z' },
      { year: '1900', electronicYear: '1999', lastUpdated: '2021-01-03' },
      { year: 'n.d.', electronicYear: '2017', lastUpdated: '2021-01-02' },
      { year: '1919', electronicYear: 'October 12, 2020', lastUpdated: 'not a date' },
      { year: '0000', electronicYear: '2020', lastUpdated: '2021-02-31' }
    ),
    []
  )
  assert.deepEqual(ids(groups, 'Before 1900'), ['LLS:0'])
  assert.deepEqual(ids(groups, 'A century to digital'), ['LLS:0', 'LLS:3'])
  assert.deepEqual(ids(groups, 'Recently updated'), ['LLS:0', 'LLS:1'])
})

test('a century apart keeps actual companions adjacent and never changes them inside a filter', () => {
  const books = library(
    { title: 'Early view', subjects: ['Bible. O.T. Genesis'], year: '1801' },
    { title: 'Middle view', subjects: ['Bible. O.T. Genesis'], year: '1862' },
    { title: 'New view', subjects: ['Bible. O.T. Genesis'], year: '2002' },
    { title: 'Romans', year: '1870–1872' },
    { title: 'Romans', year: '1970' },
    { title: 'Psalms', year: '1900' },
    { title: 'Psalms', year: '1999' },
    { subjects: ['Bible. O.T. Genesis', 'Bible. N.T. Romans'], year: '1650' }
  )
  for (const seed of [0, 1, 3, 20]) {
    const paired = shelf(discover(books, [], seed), 'A century apart')
    assert.equal(paired.length, 4)
    for (const i of [0, 2]) {
      const [early, late] = paired.slice(i, i + 2)
      assert.equal(early.companion, late.id)
      assert.equal(late.companion, early.id)
      assert.deepEqual(early.scriptures, late.scriptures)
      assert.ok(parseInt(late.year) - parseInt(early.year) >= 100)
    }
  }
  const filtered = matchBooks(books, 'new view', { discovery: 'A century apart' })
  assert.deepEqual(
    filtered.map((b) => b.companion),
    ['LLS:0']
  )
})

test('author links and unique subjects use the entire catalogue, even in a small view', () => {
  const books = library(
    { type: 'Bible Commentary', authors: ['Wright, Alice'], subjects: ['Grace'] },
    { authors: ['Smith, Tim', 'Wright, Alice'], subjects: ['Grace', 'Discipleship'] },
    { subjects: ['Teaching'], type: 'Letters' },
    { subjects: [] }
  )
  const groups = discover(books.slice(1), [])
  assert.deepEqual(ids(groups, 'Beyond the commentary'), ['LLS:1'])
  assert.deepEqual(ids(groups, 'One-of-a-kind topics'), ['LLS:2'])
  assert.deepEqual(ids(groups, 'Lives & letters'), ['LLS:2'])
  assert.match(books[1].discoveryNotes['Beyond the commentary'], /Alice Wright/)
  assert.equal(books[1].commentaryId, books[0].id)
})

test('the details of a discovered title can explain a related book by subject alone', () => {
  const books = library({ subjects: ['Prayer--History.'] }, { subjects: ['Prayer--History.'] })
  assert.equal(related(books[0], books)[0].why, 'Topic · Prayer · History')
})

test('ratings, community tags, languages and personal favourites have separate evidence', () => {
  const groups = discover(
    library(
      {
        type: 'Bible Commentary',
        community: ['Commentary-Pastoral'],
        communityRating: '4.0',
        languages: ['English'],
        series: 'Notes',
        rating: '5',
        authors: ['Poet, Pat'],
      },
      {
        type: 'Bible Commentary',
        community: ['commentaryscholarly'],
        languages: ['English'],
        communityRating: '4,3',
        authors: ['Poet, Pat'],
      },
      { type: 'Atlas', communityRating: '3.9', languages: ['Greek'] },
      { type: 'Monograph', community: ['commentarypastoral'], communityRating: '40', rating: '0' },
      { languages: [], communityRating: '4stars' }
    ),
    []
  )
  assert.deepEqual(ids(groups, 'Community favourites'), ['LLS:0', 'LLS:1'])
  assert.deepEqual(ids(groups, 'Highly rated standalones'), ['LLS:1'])
  assert.deepEqual(ids(groups, 'More by your favourites'), ['LLS:1'])
  assert.deepEqual(ids(groups, 'Pastoral commentaries'), ['LLS:0'])
  assert.deepEqual(ids(groups, 'Scholarly commentaries'), ['LLS:1'])
  assert.deepEqual(ids(groups, 'Other languages'), ['LLS:2'])
  assert.deepEqual(ids(groups, 'Maps & illustrations'), ['LLS:2'])
})

test('daily selections and shuffles vary the shelves without losing titles or old links', () => {
  const books = library(
    { type: 'Letters', year: '1880', series: 'A', authors: ['Poet, Pat'], license: 'Temporary' },
    { type: 'Sermons', year: '1878', series: 'A', authors: ['Poet, Pat'] },
    { type: 'Devotional', year: '1800', series: 'B', communityRating: '4' },
    { type: 'Atlas', year: '1899', publishers: ['Publisher'], authors: ['Writer, Alex'] }
  )
  const picks = (shuffle, day) => discover(books, [books[0]], shuffle, day)
  const first = picks(0, 3000)
  assert.deepEqual(first, picks(0, 3000))
  assert.equal(first[0].label, deskShelf)
  assert.deepEqual(ids(first, deskShelf), ['LLS:1'])
  assert.ok(first.every((g) => g.books.length && discoveryInfo[g.label]))
  assert.equal(new Set(first.map((g) => g.label)).size, first.length)
  for (const next of [picks(1, 3000), picks(0, 3001)]) {
    assert.notDeepEqual(
      next.slice(1, 5).map((g) => g.label),
      first.slice(1, 5).map((g) => g.label)
    )
    for (const { label } of first) assert.deepEqual(ids(first, label), ids(next, label))
    const preview = shelf(next, 'Before 1900').slice(0, 3)
    assert.equal(new Set(preview.map((b) => b.series || b.id)).size, 3)
  }
  assert.equal(discoveryLabel('Between rooms'), 'Across sections')
  assert.equal(discoveryLabel('Related to your study desk'), deskShelf)
  assert.equal(discoveryLabel('Outside the rooms'), 'Uncategorised books')
  assert.deepEqual(discover([], []), [])
})

test('shuffling keeps the parts of each course together without guessing from an unrelated title', () => {
  const books = library(
    { type: 'Courseware Media Collection', title: 'NT201 The Gospels (Audio)' },
    { type: 'Courseware Textbook', title: 'My notes', original: 'NT201 The Gospels (Activities)' },
    { type: 'Courseware Textbook', title: 'NT201 The Gospels' },
    { type: 'Courseware Media Collection', title: 'Greek Videos' },
    { type: 'Courseware Textbook', title: 'Greek' },
    { type: 'Monograph', title: 'Greek' },
    { type: 'Bible Commentary', title: '1 & 2 Kings', community: ['commentaryapplication'] }
  )
  for (const seed of [1, 2, 3]) {
    const groups = discover(books, [], seed)
    const parts = shelf(groups, 'Course materials')
    assert.equal(parts.length, 5)
    const first = parts.findIndex((book) => book.id === 'LLS:2')
    assert.deepEqual(
      parts.slice(first, first + 3).map((book) => book.course.part),
      ['Textbook', 'Activities', 'Audio']
    )
    assert.deepEqual(ids(groups, 'Applying Scripture'), ['LLS:6'])
    assert.deepEqual(ids(groups, 'Several books, one volume'), ['LLS:6'])
  }
})
