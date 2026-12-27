import { byStyle, evidence } from './spines/registry.js'
import { msg } from './languages.js'
import { messageFor, t } from './i18n.js'

// The guide's public volume names provide real examples of Folio's bindings.
// Everything else is illustrative. No personal export or Logos ID is bundled.
const sets = [
  ['totc', 'IVP'],
  ['tntc', 'IVP'],
  ['nac', 'B&H'],
  ['nivac', 'Zondervan', 'Commentary Application'],
  ['bst', 'IVP', 'Commentary Pastoral'],
  ['ptw', 'Crossway'],
  ['nicot', 'Eerdmans', 'Commentary Scholarly'],
  ['nicnt', 'Eerdmans', 'Commentary Scholarly'],
  ['pntc', 'Eerdmans'],
  ['nte', 'SPCK'],
  ['ote', 'SPCK'],
  ['macnt', 'Moody'],
  ['esvec', 'Crossway'],
]

const otherBooks = [
  ['Morning & Evening', 'Devotional', 'Spurgeon, Charles', 'Devotions', '1865'],
  ['The Treasury of David', 'Bible Commentary', 'Spurgeon, Charles', 'Bible. Psalms', '1869'],
  ['The Pilgrim’s Progress', 'Monograph', 'Bunyan, John', 'Christian life', '1678'],
  ['Grace Abounding', 'Autobiography', 'Bunyan, John', 'Christian experience', '1666'],
  ['Confessions', 'Autobiography', 'Augustine', 'Early church'],
  ['The City of God', 'Theology', 'Augustine', 'Church history'],
  ['The Imitation of Christ', 'Devotional', 'Thomas à Kempis', 'Spiritual formation'],
  ['A Serious Call to a Devout and Holy Life', 'Monograph', 'Law, William', 'Christian life', '1729'],
  ['On the Incarnation', 'Theology', 'Athanasius', 'Christology'],
  ['The Practice of the Presence of God', 'Devotional', 'Brother Lawrence', 'Christian life'],
  ['Lectures to My Students', 'Lectures', 'Spurgeon, Charles', 'Preaching', '1875'],
  ['The Reformed Pastor', 'Monograph', 'Baxter, Richard', 'Pastoral ministry', '1656'],
  ['Commentary on Romans', 'Bible Commentary', 'Calvin, John', 'Bible. Romans', '1540'],
  ['Institutes of the Christian Religion', 'Systematic Theology', 'Calvin, John', 'Reformation', '1559'],
  ['A Commentary on Galatians', 'Bible Commentary', 'Luther, Martin', 'Bible. Galatians', '1535'],
  ['A Collection of Hymns', 'Hymnal', 'Wesley, John', 'Worship', '1780'],
  ['A Guide to the Psalms', 'Study Guide', '', 'Bible. Psalms'],
  ['Prayers for the Church Year', 'Prayers', '', 'Prayer'],
  ['Reading the Gospels', 'Bible Study', '', 'Gospels'],
  ['The World of Paul', 'Atlas', '', 'Biblical studies'],
  ['The Journeys of Paul', 'Maps', '', 'Bible. Acts'],
  ['A Handbook of Biblical Greek', 'Grammar', '', 'Greek'],
  ['Hebrew Poetry', 'Courseware Textbook', '', 'Hebrew'],
  ['Hebrew Poetry (Activities)', 'Courseware Textbook', '', 'Hebrew'],
  ['Hebrew Poetry (Videos)', 'Courseware Media Collection', '', 'Hebrew'],
  ['The Greek New Testament', 'Bible', '', 'Greek'],
  ['Dictionary of Biblical Imagery', 'Dictionary', '', 'Biblical studies'],
  ['A Short History of the Early Church', 'Church History', '', 'Early church'],
  ['One-Volume Bible Commentary', 'Bible Commentary', '', 'Biblical studies'],
]

function record(id, title, type, author, subjects, year = '') {
  return {
    id: 'SAMPLE:' + id,
    title,
    original: title,
    short: '',
    type,
    subjects,
    year,
    authors: author ? [author] : [],
    series: '',
    publishers: [],
    tags: [],
    community: [],
    languages: [title === 'The Greek New Testament' ? 'Greek' : 'English'],
    license: '',
    edition: '',
    rating: '',
    communityRating: '',
    description: '',
  }
}

function subjectsFor(title) {
  if (title === 'The Letters of John') return ['Bible. 1 John', 'Bible. 2 John', 'Bible. 3 John']
  if (title === 'The Letters to the Thessalonians')
    return ['Bible. 1 Thessalonians', 'Bible. 2 Thessalonians']
  return ['Biblical studies']
}

// Only localize the two original examples. Preserve new shelves and edits
// made while exploring the sample, just as we do for a real library.
const examples = {
  'project-prayer': { name: msg('Prayer & worship'), desc: msg('Readings for the week') },
  'project-romans': { name: msg('Studying Romans'), desc: '' },
}
export function sampleShelves(projects, previousLanguage) {
  return projects.map((project) => {
    const example = examples[project.id]
    if (!example) return project
    const next = { ...project }
    for (const [field, key] of Object.entries(example))
      if (key && project[field] === messageFor(previousLanguage, key)) next[field] = t(key)
    return next
  })
}

export function sampleLibrary() {
  const records = []
  for (const [key, publisher, tag] of sets) {
    const series = byStyle.get(key)
    for (const [i, title] of evidence(series).names.entries()) {
      // Leave a few gaps so the map also demonstrates empty shelves.
      if (key === 'esvec' && ![0, 4, 7, 8, 9, 10, 11].includes(i)) continue
      const author =
        key === 'macnt' ? 'MacArthur' : series.references.find((r) => r.by && r.volumes.includes(title))?.by
      const book = record(key + '-' + i, title, 'Bible Commentary', author, subjectsFor(title))
      book.series = series.name
      book.publishers = [publisher]
      if (tag) book.community = [tag]
      records.push(book)
    }
  }
  for (const [i, [title, type, author, topic, year]] of otherBooks.entries()) {
    const book = record('book-' + i, title, type, author, [topic], year)
    if (year) book.tags = ['Classics']
    records.push(book)
  }
  const readings = records.filter(
    (b) => ['Devotional', 'Hymnal', 'Prayers'].includes(b.type) || b.subjects.includes('Bible. Psalms')
  )
  return {
    name: t('Sample library'),
    records,
    arrivals: records.filter((b) => b.id.startsWith('SAMPLE:nivac-')).map((b) => b.id),
    workspace: {
      projects: sampleShelves(
        [
          {
            id: 'project-prayer',
            ...examples['project-prayer'],
            color: '#9b613f',
            ids: readings.map((b) => b.id),
          },
          {
            id: 'project-romans',
            ...examples['project-romans'],
            color: '#426857',
            ids: [],
            rule: {
              q: '',
              filters: [
                { field: 'rooms', value: 'commentaries' },
                { field: 'scriptures', value: 'Romans' },
              ],
            },
          },
        ],
        'en'
      ),
    },
  }
}
