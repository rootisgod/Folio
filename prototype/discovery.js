import { authorName, digest, fold, publicationYear, topicLabel } from './metadata.js'

export const deskShelf = 'Related to your Working Shelf'
export const arrivalsShelf = 'New arrivals'
export const forgottenShelf = 'Forgotten corners'
export const centuryShelf = 'A century apart'
export const authorShelf = 'Beyond the commentary'
export const courseShelf = 'Course materials'

// The label is also the bookmark. Keep links from the earlier terminology working.
const previousNames = new Map([
  ['Between rooms', 'Across sections'],
  ['Outside the rooms', 'Uncategorised books'],
  ['Related to your study desk', deskShelf],
])
export const discoveryLabel = (label) => previousNames.get(label) || label

const day = 86400000
function updateDay(value) {
  // Keep the calendar date in the export's time zone, even on another computer.
  const date = value?.match(/^(\d{4}-\d\d-\d\d)(?:T|$)/)?.[1]
  if (!date || !Number.isFinite(Date.parse(value))) return
  const ms = Date.parse(date)
  if (Number.isFinite(ms) && new Date(ms).toISOString().startsWith(date)) return ms / day
}

export function stars(value) {
  if (!/^\d(?:[.,]\d+)?$/.test(value)) return 0
  const rating = Number(value.replace(',', '.'))
  return rating > 0 && rating <= 5 ? rating : 0
}
const ratingNote = (b) => 'Community rating · ' + stars(b.communityRating).toFixed(1) + ' / 5'

// A Logos course can arrive as several independent resources. Strip only the
// format suffix, keeping the full course title so unrelated resources stay apart.
function coursePart(b) {
  if (!/^Courseware (Textbook|Media Collection)$/i.test(b.type)) return
  const title = b.original || b.title
  const suffix = title.match(/(?:\s+\((Activities|Videos?|Audio)\)|:\s*(Outline)|\s+(Videos?))$/i)
  const name = title.slice(0, suffix?.index).trim()
  const kind = suffix?.slice(1).find(Boolean)?.toLowerCase()
  const parts = {
    activities: 'Activities',
    outline: 'Outline',
    video: 'Videos',
    videos: 'Videos',
    audio: 'Audio',
  }
  const part = parts[kind] || (/Textbook/i.test(b.type) ? 'Textbook' : 'Media')
  return { key: fold(name), name, part, code: name.match(/^[A-Z]{2,4}\d{2,4}\b/)?.[0] }
}

function commentary(tags, ...kinds) {
  return commentaryNotes[tags.find((tag) => kinds.includes(tag))]
}
const commentaryNotes = {
  commentarypastoral: 'Community tag · Pastoral commentary',
  commentarydevotional: 'Community tag · Devotional commentary',
  commentarycritical: 'Community tag · Critical commentary',
  commentaryscholarly: 'Community tag · Scholarly commentary',
}

// A match can provide a short, book-specific reason for the spine preview.
// Rules always see the whole library. A filter must never manufacture a rarity.
const sections = {
  'Through time': [
    {
      label: 'Before 1900',
      info: 'Published before 1900, using the first year of a date range.',
      match: (b, c) => c.year > 0 && c.year < 1900,
    },
    {
      label: centuryShelf,
      info: 'The earliest and latest studies of a single Bible book, published at least 100 years apart.',
      match: (b, c) => b.companion && b.scriptures[0] + ' · ' + c.year + ' and ' + c.years.get(b.companion),
    },
    {
      label: 'A century to digital',
      info: 'At least 100 years between the publication and electronic publication dates listed by Logos.',
      match: (b, c) => {
        const digital = publicationYear(b.electronicYear)
        return c.year && digital - c.year >= 100 && c.year + ' · Digital edition ' + digital
      },
    },
    {
      label: 'Ancient texts',
      info: 'Manuscripts and translations of ancient texts, even when the edition itself is recent.',
      match: (b) => /^Ancient Manuscript( Translation)?$/i.test(b.type) && b.type,
    },
  ],
  'Authors & subjects': [
    {
      label: authorShelf,
      info: 'Other kinds of books by authors whose commentaries are in your library.',
      match: (b, c) => {
        if (b.commentary) return false
        const writer = b.authors.find((a) => c.commentators.has(a))
        if (writer) b.commentaryId = c.commentators.get(writer)
        return writer && 'Commentator · ' + authorName(writer)
      },
    },
    {
      label: 'Lives & letters',
      info: 'Biographies, autobiographies, letters and personal journals.',
      match: (b) => /^(Biography|Autobiography|Letters|Personal Journal)$/i.test(b.type) && b.type,
    },
    {
      label: 'One-of-a-kind topics',
      info: 'No other book in your library shares any of these exact Logos subjects.',
      match: (b, c) =>
        b.subjects.length && b.subjects.every((s) => c.subjects.get(s) === 1) && topicLabel(b.subjects[0]),
    },
    {
      label: 'Authors with one book',
      info: 'Each has one named author whose work appears only once in this library.',
      match: (b, c) => b.authors.length === 1 && c.authors.get(b.authors[0]) === 1,
    },
    {
      label: 'Across sections',
      info: 'Books that appear in three or more library sections.',
      match: (b) => b.rooms.length >= 3 && b.rooms.length + ' library sections',
    },
  ],
  'Ways to study': [
    {
      label: 'Several books, one volume',
      info: 'Commentaries covering more than one Bible book, based on their titles and Logos subjects.',
      match: (b) => b.commentary && b.scriptures.length > 1 && b.scriptures.join(' · '),
    },
    {
      label: courseShelf,
      info: 'Textbooks, activities and media grouped together by course title.',
      match: (b) => b.course && b.course.part + ' · ' + (b.course.code || b.course.name),
    },
    {
      label: 'Maps & illustrations',
      info: 'Atlases, maps, diagrams and illustrations, plus books the community tagged for their images.',
      match: (b, c) => {
        if (/Atlas|Maps|Diagrams|Illustrations/i.test(b.type)) return b.type
        const tag = c.tags.find((t) => ['maps', 'pictures', 'images'].includes(t))
        return tag && 'Community tag · ' + tag
      },
    },
    {
      label: 'For quiet reading',
      info: 'Devotionals, prayer books and hymnals to dip into.',
      match: (b) => /^(Calendar Devotional|Devotional|Prayers?|Hymnal)$/i.test(b.type) && b.type,
    },
    {
      label: 'Sermons & lectures',
      info: 'Books listed as sermons or lectures, ready to explore by speaker or subject.',
      match: (b) => /^(Sermons?|Lectures?)$/i.test(b.type) && b.type,
    },
    {
      label: 'Other languages',
      info: 'Resources in a language other than the most common one in your library.',
      match: (b, c) => c.language && b.languages.find((l) => l !== c.language),
    },
  ],
  'Community picks': [
    {
      label: 'Highly rated standalones',
      info: 'No series listed and a Logos community rating of at least 4 out of 5.',
      match: (b) => !b.series && stars(b.communityRating) >= 4 && ratingNote(b),
    },
    {
      label: 'Pastoral commentaries',
      info: 'Commentaries tagged pastoral or devotional by the Logos community.',
      match: (b, c) => b.commentary && commentary(c.tags, 'commentarypastoral', 'commentarydevotional'),
    },
    {
      label: 'Scholarly commentaries',
      info: 'Commentaries tagged scholarly or critical by the Logos community.',
      match: (b, c) => b.commentary && commentary(c.tags, 'commentaryscholarly', 'commentarycritical'),
    },
    {
      label: 'Applying Scripture',
      info: 'Commentaries the Logos community has tagged for practical application.',
      match: (b, c) =>
        b.commentary && c.tags.includes('commentaryapplication') && 'Community tag · Application commentary',
    },
    {
      label: 'Church fathers',
      info: 'Writings by and about the church fathers, identified by community tags.',
      match: (b, c) => c.tags.includes('churchfathers') && 'Community tag · Church fathers',
    },
    {
      label: 'Community favourites',
      info: 'Books rated at least 4 out of 5 by the Logos community.',
      match: (b) => stars(b.communityRating) >= 4 && ratingNote(b),
    },
  ],
  'Your collection': [
    {
      label: 'More by your favourites',
      info: 'Unrated titles by authors of books you rated at least 4 out of 5 in Logos.',
      match: (b, c) => {
        const writer = b.authors.find((a) => c.favourites.has(a))
        return !stars(b.rating) && writer && 'Also by ' + authorName(writer)
      },
    },
    {
      label: 'Recently updated',
      info: 'Logos updates in the 30 days ending on the latest update in your export.',
      match: (b, c) => c.latest - c.updated.get(b.id) < 30 && 'Updated · ' + b.lastUpdated.slice(0, 10),
    },
    {
      label: 'Only volume in a series',
      info: 'The one volume of a named series that appears in your export.',
      match: (b, c) => b.series && c.series.get(b.series) === 1,
    },
    {
      label: 'Short series',
      info: 'Series with just two or three volumes in your library.',
      match: (b, c) => [2, 3].includes(c.series.get(b.series)),
    },
    {
      label: 'Unique publishers',
      info: 'The only book in your library from each of these publishers.',
      match: (b, c) =>
        b.publishers.length === 1 && c.publishers.get(b.publishers[0]) === 1 && b.publishers[0],
    },
    {
      label: 'Uncategorised books',
      info: 'Books Folio could not match to a library section.',
      match: (b) => !b.rooms.length,
    },
    {
      label: 'Single volumes',
      info: 'Books that Logos lists without a series.',
      match: (b) => !b.series,
    },
    {
      label: 'Temporary licences',
      info: 'Books listed with a temporary licence in your latest export.',
      match: (b) => /^temporary$/i.test(b.license),
    },
  ],
}
const rules = Object.values(sections).flat()
export const discoveryInfo = {
  [deskShelf]: 'Books that share a Bible book, topic or author with a book on your Working Shelf.',
  [arrivalsShelf]: 'Resources in your latest import that were missing from the previous one.',
  [forgottenShelf]: 'Books the other discoveries in your catalogue missed.',
  ...Object.fromEntries(rules.map((rule) => [rule.label, rule.info])),
}
export const discoverySections = [
  ['Your library', [arrivalsShelf, forgottenShelf]],
  ['Working Shelf', [deskShelf]],
  ...Object.entries(sections).map(([heading, entries]) => [heading, entries.map((r) => r.label)]),
]

function increment(counts, key) {
  counts.set(key, (counts.get(key) || 0) + 1)
}

function libraryContext(books) {
  const authors = new Map(),
    subjects = new Map(),
    publishers = new Map(),
    series = new Map()
  const languages = new Map(),
    favourites = new Set(),
    commentators = new Map()
  const years = new Map(),
    endpoints = new Map(),
    updated = new Map()
  let latest = -Infinity
  for (const b of books) {
    for (const a of b.authors) {
      increment(authors, a)
      if (b.commentary && !commentators.has(a)) commentators.set(a, b.id)
      if (stars(b.rating) >= 4) favourites.add(a)
    }
    for (const s of b.subjects) increment(subjects, s)
    for (const p of b.publishers) increment(publishers, p)
    for (const l of b.languages) increment(languages, l)
    if (b.series) increment(series, b.series)
    const date = updateDay(b.lastUpdated)
    if (date !== undefined) {
      updated.set(b.id, date)
      latest = Math.max(latest, date)
    }
    const year = publicationYear(b.year)
    years.set(b.id, year)
    // Single-book studies give each title at most one unambiguous companion.
    if (year && b.scriptures.length === 1) {
      const passage = b.scriptures[0]
      if (!endpoints.has(passage)) endpoints.set(passage, { early: b, late: b })
      const pair = endpoints.get(passage)
      if (year < years.get(pair.early.id)) pair.early = b
      if (year > years.get(pair.late.id)) pair.late = b
    }
  }
  for (const { early, late } of endpoints.values()) {
    if (years.get(late.id) - years.get(early.id) < 100) continue
    early.companion = late.id
    late.companion = early.id
  }
  const [first, second] = [...languages].sort((a, b) => b[1] - a[1])
  const language = first && first[1] !== second?.[1] ? first[0] : null
  return { authors, subjects, publishers, series, commentators, favourites, years, updated, latest, language }
}

export function assignDiscoveries(books, arrivals = []) {
  const library = libraryContext(books)
  const added = new Set(arrivals)
  for (const b of books) {
    const tags = b.community.map((t) => fold(t).replaceAll(' ', ''))
    const context = { ...library, year: library.years.get(b.id), tags }
    b.course = coursePart(b)
    b.discovery = []
    b.discoveryNotes = {}
    for (const { label, match } of rules) {
      const result = match(b, context)
      if (!result) continue
      b.discovery.push(label)
      if (typeof result === 'string') b.discoveryNotes[label] = result
    }
    if (added.has(b.id)) {
      b.discovery.push(arrivalsShelf)
      b.discoveryNotes[arrivalsShelf] = 'Added since your previous export'
    }
    // Decide once against every catalogue rule. Narrowing a view or changing
    // the temporary Working Shelf must never invent a forgotten book.
    if (!b.discovery.length) {
      b.discovery.push(forgottenShelf)
      b.discoveryNotes[forgottenShelf] = b.series || b.type
    }
  }
}

export function workingShelf(books, desk) {
  const skip = new Set(desk.map((b) => b.id))
  const shared = ['scriptures', 'authors', 'subjects'].map((k) => [k, new Set(desk.flatMap((b) => b[k]))])
  return books.filter(
    (b) => !skip.has(b.id) && shared.some(([key, values]) => b[key].some((v) => values.has(v)))
  )
}

export const isGroupedShelf = (label) => label === centuryShelf || label === courseShelf
const courseOrder = ['Textbook', 'Outline', 'Activities', 'Videos', 'Audio', 'Media']

// Keep a study and its companions together. This also works when filters
// leave only one of them visible.
export function discoverySets(books, label) {
  const sets = new Map()
  for (const b of books) {
    const key = label === centuryShelf ? b.scriptures[0] : b.course.key
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key).push(b)
  }
  return [...sets.values()]
}

function shuffled(items, label, seed) {
  const order = items.slice()
  if (order.length === 2) return seed % 2 ? order.reverse() : order
  let state = digest(seed + '|' + label)
  for (let i = order.length - 1; i > 0; i--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    const j = Math.floor((state / 2 ** 32) * (i + 1))
    const next = order[j]
    order[j] = order[i]
    order[i] = next
  }
  return order
}

function mix(books, label, seed) {
  if (isGroupedShelf(label)) {
    const rank =
      label === centuryShelf ? (b) => publicationYear(b.year) : (b) => courseOrder.indexOf(b.course.part)
    const sets = shuffled(discoverySets(books, label), label, seed)
    return sets.flatMap((set) => set.sort((a, b) => rank(a) - rank(b)))
  }
  // Prioritise different sets and authors without losing any volumes.
  const seen = new Set(),
    first = [],
    rest = []
  for (const book of shuffled(books, label, seed)) {
    const key = book.series || book.authors[0] || book.id
    if (seen.has(key)) rest.push(book)
    else {
      first.push(book)
      seen.add(key)
    }
  }
  return first.concat(rest)
}

function localDay() {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / day
}
function rotate(values, offset) {
  if (!values.length) return []
  const at = offset % values.length
  return values.slice(at).concat(values.slice(0, at))
}

export function discover(books, desk, shuffle = 0, today = localDay()) {
  const buckets = new Map()
  for (const b of books) {
    for (const label of b.discovery) {
      if (!buckets.has(label)) buckets.set(label, [])
      buckets.get(label).push(b)
    }
  }
  const result = []
  if (desk.length) {
    const suggestions = workingShelf(books, desk)
    if (suggestions.length)
      result.push({ label: deskShelf, books: mix(suggestions, deskShelf, today + shuffle) })
  }
  if (buckets.has(arrivalsShelf)) {
    result.push({
      label: arrivalsShelf,
      books: mix(buckets.get(arrivalsShelf), arrivalsShelf, today + shuffle),
    })
    buckets.delete(arrivalsShelf)
  }

  // Take one shelf from each category before repeating a category. Keep the
  // picker in a fixed order, independent of the day's changing suggestions.
  const lists = discoverySections
    .map(([, labels]) =>
      rotate(
        labels.filter((label) => buckets.has(label)),
        today + shuffle
      )
    )
    .filter((list) => list.length)
  const ordered = rotate(lists, today + shuffle)
  for (let index = 0; index < Math.max(0, ...ordered.map((list) => list.length)); index++) {
    for (const list of ordered) {
      const label = list[index]
      if (label) result.push({ label, books: mix(buckets.get(label), label, today + shuffle) })
    }
  }
  return result
}
