import { t } from './i18n.js'
import { msg } from './languages.js'
import { authorName, digest, fold, isCommentaryType, publicationYear, topicLabel } from './metadata.js'
import { assignDiscoveries } from './discovery.js'
import { germanBibleNames } from './german-bible.js'
export { authorName, digest, fold, topicLabel }
export { discover, deskShelf, discoveryLabel, discoveryInfo } from './discovery.js'

export const scripture =
  'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|Ecclesiastes|Song of Songs|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split(
    '|'
  )
export const unique = (a) => [...new Set(a.filter(Boolean))]
export const alphabetical = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare
export const byTitle = (a, b) => alphabetical(a.sortTitle, b.sortTitle) || alphabetical(a.id, b.id)
const standardNames = new Map(scripture.map((s) => [fold(s), s]))
for (const [alias, canonical] of [
  ['song of solomon', 'Song of Songs'],
  ['canticles', 'Song of Songs'],
  ['psalm', 'Psalms'],
  ['apocalypse', 'Revelation'],
  ['revelation of john', 'Revelation'],
  ['acts of the apostles', 'Acts'],
])
  standardNames.set(alias, canonical)
// Accept German names in explicit Bible subjects and commentary titles.
// A name like "Johannes" in a biography is insufficient evidence on its own.
const bibleNames = new Map(standardNames)
for (const [name, aliases] of Object.entries(germanBibleNames))
  for (const alias of aliases) bibleNames.set(fold(alias), name)
const namePattern = (names) => [...names.keys()].sort((a, b) => b.length - a.length).join('|')
const allNames = namePattern(bibleNames)
const biblePattern = new RegExp('^(?:' + allNames + ')\\b')
const fromCommentary = new RegExp('\\b(?:' + allNames + ')\\b', 'g')
const fromTitle = new RegExp('\\b(?:' + namePattern(standardNames) + ')\\b', 'g')
function relatedScriptures(b) {
  // Explicit Bible subjects have priority, especially for commentaries covering several books.
  const result = []
  for (const subject of b.subjects) {
    const match = subject.match(
      /(?:^|--)(?:Bible|Bibel)[., ]+\s*(?:[ONA]\.?\s*T\.?\s+|(?:New|Old|Altes|Neues) Testament\.?\s+)?(.+)/i
    )
    if (match) {
      const found = fold(match[1]).match(biblePattern)?.[0]
      if (found) result.push(bibleNames.get(found))
    }
  }
  if (!result.length) {
    const main = b.title.split(':')[0].trim()
    // When a commentary title itself is a range, include the books between
    // the two endpoints. "Genesis 1–15" is a chapter range and stays Genesis.
    if (b.commentary) {
      const parts = main.replace(/^1\.?\s*([–—-])\s*([23])\.?\s+(\p{L}+)$/u, '1 $3$1$2 $3').split(/[–—-]/)
      if (parts.length === 2) {
        const [first, last] = parts.map((name) => scripture.indexOf(bibleNames.get(fold(name))))
        if (first >= 0 && last > first) return scripture.slice(first, last + 1)
      }
    }
    const title = fold(main.replace(/\b1\.?\s*(?:and|und|&|,|[-–])\s*2\.?\s+(\p{L}+)/giu, '1 $1 2 $1'))
    for (const name of title.match(b.commentary ? fromCommentary : fromTitle) || []) {
      if (
        /^(john|mark|james|job|acts|judges|ruth|joshua|numbers|peter|daniel|matthew|esther|luke|jude)$/i.test(
          name
        ) &&
        !b.commentary &&
        !/study guide|bible study/i.test(b.type) &&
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
  { id: 'biblical', name: msg('Biblical Studies'), art: 0 },
  { id: 'commentaries', name: msg('Commentaries'), art: 1 },
  { id: 'theology', name: msg('Theology'), art: 2 },
  { id: 'languages', name: msg('Biblical Languages'), art: 3 },
  { id: 'history', name: msg('Church History'), art: 4 },
  { id: 'ministry', name: msg('Pastoral Ministry'), art: 5 },
  { id: 'living', name: msg('Christian Living'), art: 6 },
  { id: 'reference', name: msg('Reference'), art: 7 },
  { id: 'media', name: msg('Courses & Media'), art: 8 },
]
export const themeRules = [
  [msg('Prayer & worship'), /\b(pray\w*|worship|hymn\w*|liturgy|liturgical|psalms?|sacraments?|eucharist)\b/],
  [
    msg('Christian formation'),
    /\b(disciples\w*|discipline\w*|spiritual\w*|christian li\w+|devotion\w*|holiness|sanctification)\b/,
  ],
  [
    msg('Jesus & the Gospels'),
    /\b(jesus|christology|incarnation|gospels?|synoptic|messiah|parables)\b|bible n t (matthew|mark|john|luke)\b/,
  ],
  [
    msg('Paul & his letters'),
    /\b(paul|pauline|romans|corinthians|galatians|philippians|ephesians|thessalonians|colossians|philemon|titus|timothy)\b/,
  ],
  [
    msg('Grace & salvation'),
    /\b(grace|gospel|salvation|atonement|redemption|justification|soteriology|forgiveness|sin|sanctification|cross|reconciliation)\b/,
  ],
  [
    msg('The Holy Spirit'),
    /\b(holy spirit|holy ghost|pneumatology|pentecost\w*|charismatic|spiritual gifts)\b/,
  ],
  [
    msg('Church & mission'),
    /\b(church|mission\w*|evangelis\w*|ecclesiolog\w*|outreach|baptism|missiology)\b/,
  ],
  [
    msg('Creation & covenant'),
    /\b(genesis|creation|creator|covenant\w*|origins|adam|abraham|pentateuch|torah)\b/,
  ],
  [
    msg('Suffering & hope'),
    /\b(hope|lament\w*|suffer\w*|grief|death|bereave\w*|mourning|pain|evil|job|comfort|loss)\b/,
  ],
  [msg('Wisdom & poetry'), /\b(psalms?|song of (songs|solomon)|wisdom|proverbs|ecclesiastes|poetry|job)\b/],
  [
    msg('Prophets & prophecy'),
    /\b(prophet\w*|prophecy|isaiah|jeremiah|ezekiel|daniel|amos|jonah|micah|hosea|malachi)\b/,
  ],
  [
    msg('Resurrection & the last things'),
    /\b(resurrection|end times|revelation|eschatolog\w*|apocalyp\w*|second coming|afterlife|heaven|eternal life)\b/,
  ],
  [
    msg('Preaching & teaching'),
    /\b(preach\w*|sermons?|teaching|homiletic\w*|pedagogy|religious education)\b/,
  ],
  [msg('Ethics & society'), /\b(ethics?|justice|politic\w*|poverty|culture|war|social|society|moral\w*)\b/],
  [
    msg('Reformation & renewal'),
    /\b(reform\w*|revival\w*|wesley\w*|methodis\w*|calvin\w*|luther\w*|puritan\w*)\b/,
  ],
  [
    msg('Reading Scripture'),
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
  all: msg('All books'),
  discovery: msg('Discover'),
  scriptures: msg('Bible books'),
  subjects: msg('Topics'),
  themes: msg('Themes'),
  type: msg('Book types'),
  series: msg('Series'),
  authors: msg('Authors'),
  publishers: msg('Publishers'),
  tags: msg('My tags'),
  period: msg('Publication era'),
}
export const filterNames = {
  type: msg('Book type'),
  scriptures: msg('Bible book'),
  themes: msg('Theme'),
  subjects: msg('Topic'),
  authors: msg('Author'),
  series: msg('Series'),
  publishers: msg('Publisher'),
  period: msg('Publication era'),
  languages: msg('Language'),
  tags: msg('My tags'),
  community: msg('Community tag'),
  edition: msg('Edition'),
  license: msg('Licence'),
  discovery: msg('Discover'),
}
export const listValues = (b, key) => (Array.isArray(b[key]) ? b[key] : b[key] ? [b[key]] : [])
export function catalogue(records, arrivals) {
  const books = records
    .map((record) => {
      const b = { ...record }
      b.commentary = isCommentaryType(b.type)
      b.scriptures = relatedScriptures(b)
      const words = fold([b.title, b.series, ...b.subjects, ...b.tags, ...b.community].join(' '))
      b.themes = themeRules.filter(([, test]) => test.test(words)).map(([label]) => label)
      b.rooms = destinations(b, words)
      b.rank = b.scriptures.length ? scripture.indexOf(b.scriptures[0]) : 1000
      const year = publicationYear(b.year)
      b.period = !year
        ? ''
        : year < 1700
          ? msg('Before 1700')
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
  assignDiscoveries(books, arrivals)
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
export const standalone = msg('Individual books')
export const groupValues = (book, group) =>
  group === 'series' && !book.series ? [standalone] : listValues(book, group)
export function groupBooks(books, group) {
  if (group === 'all') return books.length ? [{ label: msg('All books'), books }] : []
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
        (passage && t('Also on {book}', { book: t(passage) })) ||
        (writer && t('By {author}', { author: authorName(writer) })) ||
        (subject && t('Topic · {topic}', { topic: topicLabel(subject) })) ||
        (series && t('In {series}', { series: b.series })) ||
        (theme && t('Theme · {theme}', { theme: t(theme) }))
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
  [0, 4, msg('Creation & covenant')],
  [17, 21, msg('Wisdom & poetry')],
  [22, 38, msg('Prophets & prophecy')],
  [39, 42, msg('Jesus & the Gospels')],
  [43, 43, msg('Church & mission')],
  [44, 56, msg('Paul & his letters')],
  [57, 64, msg('Christian formation')],
  [65, 65, msg('Resurrection & the last things')],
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
