import { count, t } from './i18n.js'
import { fold, isResourceId } from './metadata.js'
import { maxPhoto } from './backup.js'
// Read only metadata. Imported values never become markup, URLs or executable rules.
const ss = 'urn:schemas-microsoft-com:office:spreadsheet'
// A workbook can mix English and localised headings. Resolve each column
// independently, leaving its values (especially the resource ID) untouched.
const headerKey = (label) => fold(label).replaceAll(' ', '')
const aliases = new Map()
for (const [field, labels] of Object.entries({
  resourceid: [
    'Ressourcen-ID',
    'Ressource-ID',
    'Werk-ID',
    'Buch-ID',
    'ID del recurso',
    'ID de recurso',
    'ID do recurso',
    'ID de la ressource',
    'ID risorsa',
    '자료 ID',
    '资源 ID',
    '資源 ID',
  ],
  title: ['Titel', 'Título', 'Titre', 'Titolo', '제목', '标题', '標題'],
  logostitle: ['Logos-Titel'],
  abbreviatedtitle: ['Kurztitel', 'Abgekürzter Titel'],
  logosabbreviatedtitle: ['Logos-Kurztitel', 'Abgekürzter Logos-Titel'],
  resourcetype: [
    'Typ',
    'Ressourcentyp',
    'Ressource-Typ',
    'Ressourcenart',
    'Werktyp',
    'Buchtyp',
    'Book type',
    'Tipo',
    'Tipo de recurso',
    'Tipo del recurso',
    'Tipo do recurso',
    'Type de ressource',
    'Type de la ressource',
    'Tipo di risorsa',
    '유형',
    '자료 유형',
    '类型',
    '资源类型',
    '類型',
    '資源類型',
  ],
  series: ['Reihe', 'Serie', 'Reihentitel', 'Colección', '시리즈', '系列'],
  authors: ['Autor', 'Autoren', 'Verfasser'],
  subjects: ['Schlagwörter', 'Schlagworte', 'Sachgebiete', 'Themen'],
  languages: ['Sprache', 'Sprachen'],
  edition: ['Ausgabe'],
  mytags: ['Meine Tags', 'Meine Schlagwörter'],
  myrating: ['Meine Bewertung'],
  communityrating: ['Community-Bewertung'],
  publishers: ['Verlag', 'Verlage'],
  publicationdate: ['Erscheinungsdatum', 'Erscheinungsjahr', 'Veröffentlichungsdatum'],
  electronicpublicationdate: ['Elektronisches Veröffentlichungsdatum', 'Elektronisches Erscheinungsdatum'],
  lastupdated: ['Zuletzt aktualisiert', 'Letzte Aktualisierung'],
  license: ['Lizenz'],
})) {
  for (const label of labels) aliases.set(headerKey(label), field)
}
function key(text) {
  const name = headerKey(text)
  return aliases.get(name) || name
}
const all = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag))
const text = (node) => node?.textContent.trim() || ''
const split = (raw) => [
  ...new Set(
    (raw || '')
      .split(/\s*;\s*/)
      .map((s) => s.trim())
      .filter(Boolean)
  ),
]

function importIssue(id, title) {
  if (!id) return title ? t('Missing resource ID') : t('Missing title and resource ID')
  if (!isResourceId(id)) return t('Unrecognised resource ID')
  if (!title) return t('Missing title')
}

export function parseLibrary(xml) {
  if (!xml.trim() || /<!DOCTYPE|<!ENTITY/i.test(xml))
    throw Error(t('Choose a Logos XML library export without document declarations or external entities.'))
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (all(doc, 'parsererror').length)
    throw Error(t('The file contains invalid XML. Export a fresh copy from Logos and try again.'))
  const records = new Map()
  const skipped = []
  let duplicates = 0
  function add(r, location) {
    const id = r.resourceid || r.id || r.resid || ''
    const short = r.abbreviatedtitle || r.logosabbreviatedtitle || r.shorttitle || ''
    const title = r.title || r.logostitle || r.displaytitle || short
    // An incomplete entry must not discard the other rows or overwrite a good
    // copy of the same book. Never invent a resource ID from a title or file name.
    const issue = importIssue(id, title)
    if (issue) {
      skipped.push([location, issue, title, id].filter(Boolean).join(' · '))
      return
    }
    if (records.has(id)) duplicates++
    records.set(id, {
      id,
      title,
      original: r.logostitle || title,
      short,
      type: r.resourcetype || r.type || 'Other',
      edition: r.edition || '',
      authors: split(r.authors || r.author),
      tags: split(r.mytags || r.tags || r.mytag),
      community: split(r.communitytags || r.communitytag),
      rating: r.myrating || '',
      communityRating: r.communityrating || '',
      publishers: split(r.publishers || r.publisher),
      year: r.publicationdate || r.pubdate || r.year || '',
      series: r.series || '',
      subjects: split(r.subjects || r.subject),
      languages: split(r.languages || r.language),
      license: r.license || r.licence || '',
      description: r.description || r.summary || '',
      ...(r.electronicpublicationdate && { electronicYear: r.electronicpublicationdate }),
      ...(r.lastupdated && { lastUpdated: r.lastupdated }),
    })
  }
  if (doc.documentElement.localName === 'Workbook') {
    for (const [index, sheet] of all(doc, 'Worksheet').entries()) {
      const name = sheet.getAttributeNS(ss, 'Name') || t('Sheet {n}', { n: index + 1 })
      let number = 0
      let headers
      for (const row of all(sheet, 'Row')) {
        const rowIndex = Number(row.getAttributeNS(ss, 'Index'))
        number = Number.isSafeInteger(rowIndex) && rowIndex > 0 ? rowIndex : number + 1
        let col = 0
        const values = []
        for (const cell of row.children) {
          if (cell.localName !== 'Cell') continue
          const index = Number(cell.getAttributeNS(ss, 'Index'))
          if (index > 0) col = index - 1
          if (col > 1024) throw Error(t('This worksheet does not look like a Logos library export.'))
          values[col++] = text(cell.getElementsByTagNameNS('*', 'Data')[0])
        }
        if (!headers) {
          if (values.some((v) => key(v) === 'resourceid'))
            headers = values.map((label) => ({ label, field: key(label) }))
          continue
        }
        if (!values.some(Boolean) || headers.every(({ label }, i) => !label || values[i] === label)) continue
        const rec = {}
        headers.forEach(({ field }, i) => {
          if (field && values[i]) rec[field] = values[i]
        })
        add(rec, t('{sheet}, row {n}', { sheet: name, n: number }))
      }
    }
  } else {
    // Also accept common resource-per-element files, including nested lists.
    const leaf = (node) =>
      node.children.length ? Array.from(node.children, leaf).filter(Boolean).join('; ') : text(node)
    const nodes = Array.from(doc.getElementsByTagName('*')).filter((n) =>
      /^(resource|record|book|item|libraryresource|libraryitem)$/i.test(n.localName)
    )
    for (const [index, node] of nodes.entries()) {
      const record = {}
      for (const attr of node.attributes) record[key(attr.localName)] = attr.value.trim()
      for (const field of node.children) {
        const k = key(field.localName)
        const value = leaf(field) || field.getAttribute('name')?.trim() || ''
        record[k] = record[k] ? record[k] + '; ' + value : value
      }
      if (
        record.title ||
        record.logostitle ||
        record.displaytitle ||
        record.resourceid ||
        record.resid ||
        record.id
      )
        add(record, t('Record {n}', { n: index + 1 }))
    }
  }
  if (!records.size && skipped.length)
    throw Error(
      t(
        'No resources could be imported. {issue}. Check the Resource ID and Title columns in your Logos export. Your library has not changed.',
        { issue: skipped[0] }
      )
    )
  if (!records.size)
    throw Error(
      t(
        'No book records found. In the Logos Library use Print/Export → Spreadsheet (Excel, etc.) to create an XML file with Resource ID and Title columns.'
      )
    )
  return { records: [...records.values()], duplicates, skipped }
}
export function decode(buffer) {
  const signature = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 2))
  return new TextDecoder(
    signature[0] === 255 ? 'utf-16le' : signature[0] === 254 ? 'utf-16be' : 'utf-8'
  ).decode(buffer)
}

export const hosted = document.documentElement.hasAttribute('data-hosted')
export function spineURLs(rows) {
  return new Map(rows.map(({ id, file }) => [id, URL.createObjectURL(file)]))
}
export function checkImageFile(file) {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > maxPhoto)
    throw Error(t('Use a PNG, JPEG or WebP image under 8 MB.'))
}
export async function checkSpine(file) {
  checkImageFile(file)
  const photo = new Image()
  photo.src = URL.createObjectURL(file)
  try {
    await photo.decode()
    if (photo.naturalWidth > photo.naturalHeight) throw Error()
  } catch {
    throw Error(t('Choose a readable, upright image cropped to the spine.'))
  } finally {
    URL.revokeObjectURL(photo.src)
  }
}
