// Keep the exported ID intact. Logos uses namespaced IDs, bare codes and braced
// timeline GUIDs. XML, both backup formats and Folio Server share this check.
const timelineId = /^(?:[\w.-]+:)?\{[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\}$/i
export function isResourceId(value) {
  if (typeof value !== 'string') return false
  if (timelineId.test(value) || /^[\w.-]+:[\w.:-]+$/.test(value)) return true
  // A bare code can also be a lookup key. Exclude inherited names and Logos filenames.
  return (
    /^[\w.-]+$/.test(value) &&
    /[a-z\d]/i.test(value) &&
    !Object.hasOwn(Object.prototype, value) &&
    !/\.(?:lbxclv|lbxlls|lbxtml|logos4)$/i.test(value)
  )
}

export const fold = (s) =>
  String(s)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\p{L}]+/gu, ' ')
    .trim()

// Logos can localise the resource type independently of the book's language.
// Match the type alone. Keep the original label for display and saved filters.
const commentaryTerms = new Set(
  [
    'commentaire', 'commentaires', 'comentario', 'comentarios', 'commentario', 'commentari',
    '주석', '주석서', '성경주석', '성경주석서',
    '注释', '注释书', '圣经注释', '圣经注释书', '註釋', '註釋書', '聖經註釋', '聖經註釋書',
  ].map(fold)
)

export function isCommentaryType(type) {
  // Match compounds such as Bibelkommentar and Bijbelcommentaar as well.
  return fold(type).split(' ').some((term) =>
    /(?:commentary|commentaries|kommentare?|commentaar|commentaren)$/.test(term) || commentaryTerms.has(term)
  )
}

export function digest(s) {
  let n = 17
  for (const c of s) n = (Math.imul(31, n) + c.codePointAt(0)) >>> 0
  return n
}
export function authorName(s) {
  const [last, ...rest] = s.split(', ')
  return rest.length ? [rest.join(', '), last].join(' ') : s
}
export const topicLabel = (v) =>
  v
    .replace(/^Bible\. ([ON])\.T\. /, '$1T · ')
    .replace(/--/g, ' · ')
    .replace(/\.$/, '')

// Logos may supply a year, a range or a date such as "October 12, 2020".
export const publicationYear = (value) => Number(value?.match(/\b[12]\d{3}\b/)?.[0]) || 0
