export const scripture =
  'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|Ecclesiastes|Song of Songs|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split(
    '|'
  )
export const fold = (s) =>
  String(s)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\p{L}]+/gu, ' ')
    .trim()
export const unique = (a) => [...new Set(a.filter(Boolean))]
export const qty = (n) => n.toLocaleString('en-GB')
export const count = (n, noun = 'book') => qty(n) + ' ' + noun + (n === 1 ? '' : 's')
export const alphabetical = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare
export const byTitle = (a, b) => alphabetical(a.sortTitle, b.sortTitle) || alphabetical(a.id, b.id)
export function digest(s) {
  let n = 17
  for (const c of s) n = (Math.imul(31, n) + c.codePointAt(0)) >>> 0
  return n
}
export function authorName(s) {
  const [last, ...rest] = s.split(', ')
  return rest.length ? [rest.join(', '), last].join(' ') : s
}
const bibleNames = new Map(scripture.map((s) => [fold(s), s]))
for (const [alias, canonical] of [
  ['song of solomon', 'Song of Songs'],
  ['canticles', 'Song of Songs'],
  ['psalm', 'Psalms'],
  ['apocalypse', 'Revelation'],
  ['revelation of john', 'Revelation'],
  ['acts of the apostles', 'Acts'],
])
  bibleNames.set(alias, canonical)
const namePattern = [...bibleNames.keys()].sort((a, b) => b.length - a.length).join('|')
const biblePattern = new RegExp('^(?:' + namePattern + ')(?:\\b|$)', 'i')
const fromTitle = new RegExp('\\b(?:' + namePattern + ')\\b', 'gi')
function relatedScriptures(b) {
  // Explicit Bible subjects have priority, especially for commentaries covering several books.
  const result = []
  for (const subject of b.subjects) {
    const match = subject.match(
      /(?:^|--)Bible[., ]+\s*(?:[ON]\.?\s*T\.?\s+|(?:New|Old) Testament\.?\s+)?(.+)/i
    )
    if (match) {
      const found = fold(match[1]).match(biblePattern)?.[0]
      if (found) result.push(bibleNames.get(found))
    }
  }
  if (!result.length) {
    const title = fold(b.title.split(':')[0].replace(/\b1\s*(?:and|&|[-–])\s*2\s+(\w+)/gi, '1 $1 2 $1'))
    for (const name of title.match(fromTitle) || []) {
      if (
        /^(john|mark|james|job|acts|judges|ruth|joshua|numbers|peter|daniel|matthew|esther|luke|jude)$/i.test(
          name
        ) &&
        !/commentary|study guide|bible study/i.test(b.type) &&
        !new RegExp('(gospel of|book of|letter of|study of|epistle of) ' + name + '\\b').test(title)
      )
        continue
      if (/^john (wesley|calvin|stott|baptist)|^acts of (faith|prayer|worship)/.test(title)) continue
      result.push(bibleNames.get(name))
    }
  }
  return unique(result).sort((a, b) => scripture.indexOf(a) - scripture.indexOf(b))
}
export const colors = ['#426857', '#9b613f', '#5a6586', '#944c43', '#827443', '#76536a']
export const rooms = [
  { id: 'biblical', name: 'Biblical Studies', art: 0 },
  { id: 'commentaries', name: 'Commentaries', art: 1 },
  { id: 'theology', name: 'Theology', art: 2 },
  { id: 'languages', name: 'Biblical Languages', art: 3 },
  { id: 'history', name: 'Church History', art: 4 },
  { id: 'ministry', name: 'Pastoral Ministry', art: 5 },
  { id: 'living', name: 'Christian Living', art: 6 },
  { id: 'reference', name: 'Reference', art: 7 },
  { id: 'media', name: 'Courses & Media', art: 8 },
]
export const themeRules = [
  ['Prayer & worship', /\b(pray\w*|worship|hymn\w*|liturgy|liturgical|psalms?|sacraments?|eucharist)\b/],
  [
    'Christian formation',
    /\b(disciples\w*|discipline\w*|spiritual\w*|christian li\w+|devotion\w*|holiness|sanctification)\b/,
  ],
  [
    'Jesus & the Gospels',
    /\b(jesus|christology|incarnation|gospels?|synoptic|messiah|parables)\b|bible n t (matthew|mark|john|luke)\b/,
  ],
  [
    'Paul & his letters',
    /\b(paul|pauline|romans|corinthians|galatians|philippians|ephesians|thessalonians|colossians|philemon|titus|timothy)\b/,
  ],
  [
    'Grace & salvation',
    /\b(grace|gospel|salvation|atonement|redemption|justification|soteriology|forgiveness|sin|sanctification|cross|reconciliation)\b/,
  ],
  ['The Holy Spirit', /\b(holy spirit|holy ghost|pneumatology|pentecost\w*|charismatic|spiritual gifts)\b/],
  ['Church & mission', /\b(church|mission\w*|evangelis\w*|ecclesiolog\w*|outreach|baptism|missiology)\b/],
  ['Creation & covenant', /\b(genesis|creation|creator|covenant\w*|origins|adam|abraham|pentateuch|torah)\b/],
  [
    'Suffering & hope',
    /\b(hope|lament\w*|suffer\w*|grief|death|bereave\w*|mourning|pain|evil|job|comfort|loss)\b/,
  ],
  ['Wisdom & poetry', /\b(psalms?|song of (songs|solomon)|wisdom|proverbs|ecclesiastes|poetry|job)\b/],
  [
    'Prophets & prophecy',
    /\b(prophet\w*|prophecy|isaiah|jeremiah|ezekiel|daniel|amos|jonah|micah|hosea|malachi)\b/,
  ],
  [
    'Resurrection & the last things',
    /\b(resurrection|end times|revelation|eschatolog\w*|apocalyp\w*|second coming|afterlife|heaven|eternal life)\b/,
  ],
  ['Preaching & teaching', /\b(preach\w*|sermons?|teaching|homiletic\w*|pedagogy|religious education)\b/],
  ['Ethics & society', /\b(ethics?|justice|politic\w*|poverty|culture|war|social|society|moral\w*)\b/],
  [
    'Reformation & renewal',
    /\b(reform\w*|revival\w*|wesley\w*|methodis\w*|calvin\w*|luther\w*|puritan\w*)\b/,
  ],
  [
    'Reading Scripture',
    /\b(exegesis|hermeneutic\w*|interpretation|translation\w*|canon|inspiration|how to read|textual criticism)\b/,
  ],
]

function destinations(b, words) {
  const ids = []
  if (
    /^(Bible|Study Bible|Bible Study|Study Guide|Bible Harmony|Bible Notes|Biblical Theology|Bible Apparatus|Bible Cross-Reference Index|.*Testament (Survey|Introduction))$/i.test(
      b.type
    ) ||
    (!b.commentary &&
      (b.scriptures.length ||
        /\b(hermeneutics|biblical studies|exegesis|bible study|bible criticism|old testament|new testament|bible introduction|pauline|gospels)\b/.test(
          words
        )))
  )
    ids.push('biblical')
  if (b.commentary) ids.push('commentaries')
  if (
    /Theology|Confessional|Catechism/i.test(b.type) ||
    /\b(theolog\w*|doctrin\w*|apologetics|christology|soteriology|creeds?|trinity|ecclesiology|eschatology|ethics|salvation|atonement|justification|christianity)\b/.test(
      words
    )
  )
    ids.push('theology')
  if (
    /Grammar|Lexicon|Ancient Manuscript|Bible Apparatus/i.test(b.type) ||
    /\b(hebrew|greek|aramaic|morphology|septuagint|interlinear|textual criticism|koine)\b/.test(words) ||
    b.languages.some((l) => /Hebrew|Greek|Latin/.test(l))
  )
    ids.push('languages')
  if (
    /History|Biography|Autobiography/i.test(b.type) ||
    /\b(church history|christian history|history of the church|reformation|patristic\w*|early church|church fathers|methodis\w*|church england history|historians?)\b/.test(
      words
    )
  )
    ids.push('history')
  if (
    /Sermon|Lecture|Service Book|Illustrations|Lectionary|Hymnal/i.test(b.type) ||
    /\b(ministr\w*|pastor\w*|sermon\w*|preach\w*|counsel\w*|worship|mission\w*|leadership|homiletics|liturgy|evangelism|discipleship)\b/.test(
      words
    )
  )
    ids.push('ministry')
  if (
    /Devotional|Prayer|Poetry|Personal Journal/i.test(b.type) ||
    /\b(christian li\w+|discipleship|spiritual\w*|pray\w*|family|marriage|parenting|devotion\w*|meditat\w*|christian conduct|christian experience)\b/.test(
      words
    )
  )
    ids.push('living')
  if (
    /Encyclopedia|Dictionary|Atlas|Handbook|Concordance|Glossary|Quotations|Thesaurus|Bibliography|Lexicon|Manual|Index/i.test(
      b.type
    ) ||
    /\b(dictionary|encyclopedia|atlas|concordance)\b/.test(words)
  )
    ids.push('reference')
  if (
    /Magazine|Journal$|Media|Interactive|Courseware|Diagram|Maps|Lecture|Audio|Video/i.test(b.type) ||
    /\b(audio|videos|courseware)\b/.test(words)
  )
    ids.push('media')
  return ids
}

export const groupNames = {
  all: 'All books',
  discovery: 'Discover',
  scriptures: 'Bible books',
  subjects: 'Topics',
  themes: 'Themes',
  type: 'Book types',
  series: 'Series',
  authors: 'Authors',
  publishers: 'Publishers',
  tags: 'My tags',
  period: 'Publication era',
}
export const filterNames = {
  type: 'Book type',
  scriptures: 'Bible book',
  themes: 'Theme',
  subjects: 'Topic',
  authors: 'Author',
  series: 'Series',
  publishers: 'Publisher',
  period: 'Publication era',
  languages: 'Language',
  tags: 'My tags',
  community: 'Community tag',
  license: 'Licence',
  discovery: 'Discover',
}
export const listValues = (b, key) => (Array.isArray(b[key]) ? b[key] : b[key] ? [b[key]] : [])
export const topicLabel = (v) =>
  v
    .replace(/^Bible\. ([ON])\.T\. /, '$1T · ')
    .replace(/--/g, ' · ')
    .replace(/\.$/, '')
export function catalogue(records) {
  const books = records
    .map((record) => {
      const b = { ...record }
      b.commentary = /commentar/i.test(b.type)
      b.scriptures = relatedScriptures(b)
      const words = fold([b.title, b.series, ...b.subjects, ...b.tags, ...b.community].join(' '))
      b.themes = themeRules.filter(([, test]) => test.test(words)).map(([label]) => label)
      b.rooms = destinations(b, words)
      b.rank = b.scriptures.length ? scripture.indexOf(b.scriptures[0]) : 1000
      const year = Number.parseInt(b.year, 10)
      b.period = !year
        ? ''
        : year < 1700
          ? 'Before 1700'
          : year < 1900
            ? Math.floor(year / 100) * 100 + 's'
            : Math.floor(year / 10) * 10 + 's'
      b.textVolume =
        b.type === 'Bible' && !!b.series && /bible text|translation|txt$|bib$/i.test(b.title + ' ' + b.id)
      b.sortTitle = b.title.replace(/^(?:the|an?|a)\s+/i, '')
      b.index = fold(
        [
          b.id,
          b.title,
          b.original,
          b.short,
          b.type,
          b.year,
          b.series,
          ...b.authors,
          ...b.authors.map(authorName),
          ...b.languages,
          ...b.themes,
          ...b.subjects,
          ...b.publishers,
          ...b.scriptures,
          ...b.tags,
          ...b.community,
        ].join(' ')
      )
      b.hash = digest(b.id)
      return b
    })
    .sort(byTitle)
  assignDiscoveries(books)
  return {
    books,
    byId: new Map(books.map((b) => [b.id, b])),
    series: unique(books.map((b) => b.series)),
    authors: unique(books.flatMap((b) => b.authors)),
    roomBooks: Object.fromEntries(rooms.map((r) => [r.id, books.filter((b) => b.rooms.includes(r.id))])),
  }
}
export function natural(a, b) {
  const volume = (b) => Number(b.title.match(/\bvol(?:ume)?\.?\s*(\d+)/i)?.[1] || 0)
  const chapter = (b) =>
    Number(
      b.subjects.join(';').match(/[ON]\.T\.\s+(?:[123] )?[A-Za-z]+\s+(\d+)/)?.[1] ||
        b.title
          .match(/\b(\d+)[–-]\d+|\bpart (\d+)/i)
          ?.slice(1)
          .find(Boolean) ||
        0
    )
  return (
    a.rank - b.rank ||
    chapter(a) - chapter(b) ||
    volume(a) - volume(b) ||
    Number(a.textVolume) - Number(b.textVolume) ||
    byTitle(a, b)
  )
}
const discoveryLabels = [
  'Authors with one book',
  'Before 1900',
  'Across sections',
  'Unique publishers',
  'Uncategorised books',
  'Short series',
  'Single volumes',
  'Temporary licences',
]
export const deskShelf = 'Related to your Working Shelf'
// Discovery links use the displayed title. Keep older saved links working.
const oldDiscoveryLabels = new Map([
  ['Between rooms', discoveryLabels[2]],
  ['Outside the rooms', discoveryLabels[4]],
  ['Related to your study desk', deskShelf],
])
export const discoveryLabel = (label) => oldDiscoveryLabels.get(label) || label
export const discoveryInfo = {
  [deskShelf]:
    'Books that share a Bible book, topic or author with a book on your Working Shelf.',
  [discoveryLabels[0]]: 'Each has one named author whose work appears only once in this library.',
  [discoveryLabels[1]]: 'Books with a publication date earlier than 1900 in Logos.',
  [discoveryLabels[2]]: 'Books that appear in three or more library sections.',
  [discoveryLabels[3]]: 'The only book in your library from each of these publishers.',
  [discoveryLabels[4]]: 'Books Folio could not match to a library section.',
  [discoveryLabels[5]]: 'Series with just two or three volumes in your library.',
  [discoveryLabels[6]]: 'Books that Logos lists without a series.',
  [discoveryLabels[7]]: 'Books listed with a temporary licence in your latest export.',
}
function assignDiscoveries(books) {
  const counts = (k) => {
    const map = new Map()
    for (const b of books) for (const v of listValues(b, k)) map.set(v, (map.get(v) || 0) + 1)
    return map
  }
  const authors = counts('authors'),
    publishers = counts('publishers'),
    series = counts('series')
  for (const b of books) {
    const include = [
      b.authors.length === 1 && authors.get(b.authors[0]) === 1,
      Number.parseInt(b.year, 10) < 1900,
      b.rooms.length >= 3,
      b.publishers.length === 1 && publishers.get(b.publishers[0]) === 1,
      !b.rooms.length,
      [2, 3].includes(series.get(b.series)),
      !b.series,
      b.license === 'Temporary',
    ]
    b.discovery = discoveryLabels.filter((_, i) => include[i])
  }
}
export function discover(books, desk, seed = 0) {
  const groups = groupBooks(books, 'discovery').sort(
    (a, b) => discoveryLabels.indexOf(a.label) - discoveryLabels.indexOf(b.label)
  )
  if (desk.length) {
    const skip = new Set(desk.map((b) => b.id))
    const shared = ['scriptures', 'authors', 'subjects'].map((k) => [k, new Set(desk.flatMap((b) => b[k]))])
    const suggestions = books.filter(
      (b) => !skip.has(b.id) && shared.some(([key, values]) => b[key].some((v) => values.has(v)))
    )
    if (suggestions.length) groups.unshift({ label: deskShelf, books: suggestions })
  }
  // All books in each group remain accessible, with a different starting shelf each day.
  const today = new Date().toDateString()
  for (const g of groups) {
    const salt = digest(g.label + today + seed)
    g.books.sort((a, b) => Math.sin(a.hash + salt) - Math.sin(b.hash + salt))
  }
  return groups
}
export const standalone = 'Individual books'
export const groupValues = (book, group) =>
  group === 'series' && !book.series ? [standalone] : listValues(book, group)
export function groupBooks(books, group) {
  if (group === 'all') return books.length ? [{ label: 'All books', books }] : []
  const buckets = new Map()
  for (const book of books) {
    for (const val of groupValues(book, group)) {
      if (!buckets.has(val)) buckets.set(val, [])
      buckets.get(val).push(book)
    }
  }
  const groups = Array.from(buckets, ([label, bs]) => ({
    label,
    books: group === 'series' && label !== standalone ? bs.sort(natural) : bs,
  }))
  return groups.sort((a, b) =>
    group === 'series' && (a.label === standalone || b.label === standalone)
      ? a.label === standalone
        ? 1
        : -1
      : group === 'scriptures'
        ? scripture.indexOf(a.label) - scripture.indexOf(b.label)
        : group === 'period'
          ? alphabetical(b.label, a.label)
          : b.books.length - a.books.length || alphabetical(a.label, b.label)
  )
}
export function matchBooks(books, search, filters) {
  const tokens = fold(search).split(' ').filter(Boolean)
  const facets = Object.entries(filters).filter(([, v]) => v)
  return books.filter(
    (b) => tokens.every((t) => b.index.includes(t)) && facets.every(([k, v]) => listValues(b, k).includes(v))
  )
}
export function related(book, books) {
  const intersect = (a, b) => a.find((x) => b.includes(x))
  const scored = books
    .filter((b) => b.id !== book.id)
    .map((b) => {
      const passage = intersect(book.scriptures, b.scriptures)
      const writer = intersect(book.authors, b.authors)
      const subject = intersect(book.subjects, b.subjects)
      const series = book.series && book.series === b.series
      const theme = intersect(book.themes, b.themes)
      const why =
        (passage && 'Also on ' + passage) ||
        (writer && 'By ' + authorName(writer)) ||
        (subject && 'Topic · ' + topicLabel(subject)) ||
        (series && 'In ' + b.series) ||
        (theme && 'Theme · ' + theme)
      return { b, why, score: 12 * !!passage + 7 * !!writer + 4 * !!subject + 3 * !!series + !!theme }
    })
    .filter((o) => o.why)
    .sort((a, b) => b.score - a.score)
  const seen = new Set()
  return scored
    .filter(({ b }) => {
      const group = b.series || b.authors[0] || b.id
      if (seen.has(group)) return false
      seen.add(group)
      return true
    })
    .slice(0, 5)
}
// Suggest broader study material without passing it off as a direct match.
const readingThemes = [
  [0, 4, 'Creation & covenant'],
  [17, 21, 'Wisdom & poetry'],
  [22, 38, 'Prophets & prophecy'],
  [39, 42, 'Jesus & the Gospels'],
  [43, 43, 'Church & mission'],
  [44, 56, 'Paul & his letters'],
  [57, 64, 'Christian formation'],
  [65, 65, 'Resurrection & the last things'],
]
export function furtherReading(name, books, selected) {
  const rank = scripture.indexOf(name)
  const theme = readingThemes.find(([a, b]) => rank >= a && rank <= b)?.[2]
  const writers = new Set(selected.flatMap((b) => b.authors))
  const seen = new Set()
  const picks = books
    .filter(
      (b) =>
        !b.commentary &&
        !b.scriptures.length &&
        b.type !== 'Bible' &&
        !/Interactive|Media|Magazine|Manual/.test(b.type) &&
        (theme ? b.themes.includes(theme) : b.authors.some((a) => writers.has(a)))
    )
    .map((b) => ({
      b,
      score:
        Number(b.authors.some((a) => writers.has(a))) * 3 +
        Number(!!theme && themeRules.find((x) => x[0] === theme)[1].test(fold(b.title))) * 2 +
        Number(/Theology|Monograph/.test(b.type)),
    }))
    .sort((a, b) => b.score - a.score)
    .filter(({ b }) => {
      const key = b.series || b.authors[0] || b.id
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map(({ b }) => b)
  return { theme, picks }
}
