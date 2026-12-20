import { fold, scripture, digest, alphabetical } from '../catalogue.js'
import abc from './series-a-c.json' with { type: 'json' }
import def from './series-d-l.json' with { type: 'json' }
import mno from './series-m-r.json' with { type: 'json' }
import stu from './series-s-z.json' with { type: 'json' }
import tyndale from './tyndale.json' with { type: 'json' }
import titles from './titles.json' with { type: 'json' }
import whole from './whole-bible.json' with { type: 'json' }

export const chartUrl = 'https://www.bestbiblecommentaries.com/commentaries-comparison-chart/'
export const wholeUrl = 'https://www.bestbiblecommentaries.com/one-volume-bible-commentary-comparison-chart/'
export const catalogueUrl = 'https://bestcommentaries.com/series/'
export const styles = [...abc, ...def, ...mno, ...stu, ...tyndale, ...titles, ...whole].sort((a, b) =>
  alphabetical(sortName(a.name), sortName(b.name))
)
function sortName(name) {
  return name.replace(/^(?:The|An?) /i, '')
}
export const byStyle = new Map(styles.map((s) => [s.id, s]))

// The same print family can have one Logos series name across both Testaments.
export const families = {
  tyndale: [
    'Tyndale Commentaries',
    'Tyndale Commentary',
    'Tyndale Commentary Series',
    'Tyndale Bible Commentaries',
    'Tyndale Old and New Testament Commentaries',
    'Tyndale OT and NT Bible Commentaries',
    'TOTC/TNTC',
  ],
  nic: [
    'New International Commentary on the Old and New Testament',
    'New International Commentary on the Old and New Testaments',
    'New International Commentary',
    'NICOT/NICNT',
    'NICNT/NICOT',
  ],
  everyone: [
    'For Everyone Bible Study Guides',
    'For Everyone',
    'For Everyone Commentary Series',
    'For Everyone Series',
    'Old and New Testaments for Everyone',
  ],
  horizons: [
    'Two Horizons',
    'Two Horizons Commentary',
    'Two Horizons Commentary Series',
    'Two Horizons Old and New Testament Commentary',
  ],
  cambridge: [
    'Cambridge Bible Commentary',
    'Cambridge Bible Commentaries',
    'Cambridge Bible Commentary on the New English Bible',
    'Cambridge Bible Commentary on the New English Bible Series',
  ],
  zec: [
    'Zondervan Exegetical Commentary',
    'Zondervan Exegetical Commentary Series',
    'Zondervan Exegetical Commentary on the Old and New Testaments',
  ],
  holman: ['Holman Commentaries', 'Holman Commentary', 'Holman Old and New Testament Commentary'],
}

export const matchKey = (s) => fold((s || '').replaceAll('&', ' and ')).replace(/^the /, '')
const named = new Map(),
  individual = new Map(),
  familyIndex = new Map()
function register(map, key, value) {
  const k = matchKey(key)
  if (!k || (map.has(k) && map.get(k) !== value)) throw Error('Ambiguous spine name — ' + key)
  map.set(k, value)
}
for (const s of styles) {
  for (const title of s.titles || []) register(individual, title, s)
  if (!s.single) {
    for (const label of [s.name, ...s.aliases]) register(named, label, s)
    // Printer marks such as IVP, CC or NIV cannot safely identify a series.
    if (
      s.mark.length >= 3 &&
      !['IVP', 'NIV', 'ESV', 'INT', 'MAC', 'NTC', 'INSIGHTS', 'OPEN'].includes(s.mark)
    )
      register(named, s.mark, s)
  }
}
for (const [id, names] of Object.entries(families)) {
  const pair = Object.fromEntries(styles.filter((s) => s.pair === id).map((s) => [s.testament, s]))
  if (!pair.OT || !pair.NT) throw Error('Missing companion design for ' + id)
  for (const name of names) register(familyIndex, name, pair)
}
export function testamentOf(book) {
  if (book.previewTestament) return book.previewTestament
  const hint = [book.short, book.id?.replace(/^LLS:/i, '')]
  for (const value of hint) {
    if (/^(?:TOTC|NICOT|THOTC|ZECOT|HOTC|ZIBBCOT)/i.test(value)) return 'OT'
    if (/^(?:TNTC|NICNT|THNTC|ZECNT|HNTC|ZIBBCNT)/i.test(value)) return 'NT'
  }
  if (book.rank >= 0 && book.rank < scripture.length) return book.rank < 39 ? 'OT' : 'NT'
  const words = [book.title, book.series, ...(book.subjects || [])].join(' ')
  if (
    /\b(?:new testament|n\.?t\.?\b|pastoral (?:epistles|letters)|paul for everyone|early christian letters|gospels)\b/i.test(
      words
    )
  )
    return 'NT'
  if (/\b(?:old testament|o\.?t\.?\b|pentateuch|minor prophets|wisdom literature)\b/i.test(words)) return 'OT'
  return ''
}
export function findStyle(b) {
  if (b.previewStyle) return b.previewStyle
  // An exact edition can be filed under a broader series, as with Wiersbe’s
  // six-volume Bible Exposition Commentary and his individual Be paperbacks.
  if (b.commentary) {
    const specific = individual.get(matchKey(b.title)) || (b.original && individual.get(matchKey(b.original)))
    if (specific) return specific
  }
  if (b.series) {
    const key = matchKey(b.series)
    if (named.has(key)) return named.get(key)
    const family = familyIndex.get(key)
    if (family) return family[testamentOf(b)] || null
  }
  if (!b.commentary) return null
  // Never infer a series from a publisher.
  for (const value of [b.short, b.id?.replace(/^LLS:/i, '')]) {
    const code =
      /^(TOTC|TNTC|NICNT|NICOT|NIVAC|THOTC|THNTC|PNTC|ZECNT|ZECOT|BECNT|IVPNTC|NIGTC)(?=\d|\b)/i.exec(
        value
      )?.[1]
    if (code) return byStyle.get(code.toLowerCase())
  }
  return null
}
export const romanVolumes = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
export function volumeOf(book) {
  if (book.previewNumber) return book.previewNumber
  const v = book.title.match(/\b(?:vol(?:ume)?\.?|book)\s+(\d+|[IVX]+)\b/i)?.[1]
  if (!v) return null
  const num = +v || romanVolumes.indexOf(v.toUpperCase())
  return num > 0 ? num : null
}
// A publisher may assign separate numbers to parts of the same Bible book.
// In that case the keys of the nested record are starting chapters.
export function printedVolume(style, book) {
  if (!style.bookNumbers) return volumeOf(book)
  const scripture = book.scriptures[0]
  const number = style.bookNumbers[scripture]
  if (!number || typeof number !== 'object') return number
  const chapter = book.title.match(
    new RegExp('\\b' + scripture + '(?:,?\\s+(?:chapters?\\s+)?)?(\\d+)\\b', 'i')
  )?.[1]
  return number[chapter]
}
export function palette(style, b) {
  const name = b.scriptures?.[0]
  const nt = (style.testament || testamentOf(b)) === 'NT'
  const index = b.previewIndex ?? (b.rank >= 0 && b.rank < 66 ? b.rank : b.hash)
  const choose = (base, more) => (more ? [base, ...more][index % (1 + more.length)] : base)
  let field =
    style.bookFields?.[name] ||
    style.volumeFields?.[b.previewIndex ?? volumeOf(b) - 1] ||
    (nt && style.ntField) ||
    choose(style.field, style.alternates)
  if (
    style.id === 'ayb' &&
    /\b(Tobit|Judith|Maccabees|Ben Sira|Sirach|Esdras|Wisdom of Solomon)\b/i.test(b.title)
  )
    field = style.accent
  if (style.id === 'dsb' && b.rank >= 39 && b.rank < 66)
    field = b.rank < 44 ? style.field : style.alternates[b.rank < 54 ? 0 : 1]
  if (style.id === 'nte' && b.rank >= 39 && b.rank < 66)
    field = b.rank < 44 ? style.field : style.alternates[b.rank < 47 ? 0 : b.rank < 65 ? 1 : 2]
  const ink = style.bookInks?.[name] || (nt && style.ntInk) || style.ink
  const accent =
    style.bookAccents?.[name] || (nt && style.ntAccent) || choose(style.accent, style.accentVariants)
  return { field, ink, accent }
}

// Count titles, not links. One shelf can show several volumes. A book seen from two
// angles contributes to both view counts but only once to the distinct volume total.
export function evidence(s) {
  const volumes = new Map(),
    views = { spine: new Set(), cover: new Set(), illustration: new Set() }
  for (const r of s.references) {
    for (const name of r.volumes) {
      const k = matchKey(name)
      volumes.set(k, name)
      views[r.view].add(k)
    }
  }
  const count = volumes.size
  return {
    count,
    names: [...volumes.values()],
    spines: views.spine.size,
    covers: views.cover.size,
    illustrations: views.illustration.size,
    draft: !s.single && (count < 3 || (!views.spine.size && !views.cover.size)),
  }
}
export function previewBook(s, title, i = 0) {
  const label =
    s.previewLabels?.[i] ||
    s.spineTitle ||
    title
      .replace(/^(?:The )?(?:Book|Gospel|Letter|Epistle) (?:of |to the |according to |to )/i, '')
      .replace(
        /^(?:Lexham Geographic Commentary on the |Spurgeon Commentary: |Exalting Jesus in |The Message of |The Interpretation of St\. )/,
        ''
      )
      .replace(/ Through the Centuries| for Everyone.*$| \(Vol\. .*$/i, '')
      .replace(/: .+$/, '')
  const words = ' ' + fold(label) + ' '
  const main =
    scripture.find((book) => words.startsWith(' ' + fold(book) + ' ')) ||
    scripture.find((book) => words.includes(' ' + fold(book) + ' '))
  const author = s.previewAuthors?.[i] || s.references.find((r) => r.by && r.volumes.includes(title))?.by
  const id = 'style-preview/' + s.id + '/' + i
  return {
    id,
    previewStyle: s,
    previewIndex: i,
    // Card order is not a source of printed volume numbers.
    previewNumber: volumeOf({ title }),
    title: label,
    series: '',
    short: '',
    hash: digest(id),
    year: '',
    type: 'Bible Commentary',
    commentary: true,
    subjects: [],
    publishers: [],
    authors: author ? [author] : [],
    scriptures: main ? [main] : [],
    previewTestament: s.previewTestaments?.[i],
    rank: main ? scripture.indexOf(main) : 1000,
  }
}
