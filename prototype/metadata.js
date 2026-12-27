// An imported ID must also survive a full backup and a shelf-only merge.
export const isResourceId = (value) => typeof value === 'string' && /^[\w.-]+:[\w.:-]+$/.test(value)

export const fold = (s) =>
  String(s)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\p{L}]+/gu, ' ')
    .trim()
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
