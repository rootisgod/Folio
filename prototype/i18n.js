import { languageCode, localeFor, msg } from './languages.js'
import de from './locales/de.json' with { type: 'json' }
import es from './locales/es.json' with { type: 'json' }
import fr from './locales/fr.json' with { type: 'json' }
import pt from './locales/pt.json' with { type: 'json' }
import it from './locales/it.json' with { type: 'json' }
import nl from './locales/nl.json' with { type: 'json' }
import ko from './locales/ko.json' with { type: 'json' }
import zhCN from './locales/zh-CN.json' with { type: 'json' }
import zhTW from './locales/zh-TW.json' with { type: 'json' }

export const translations = { de, es, fr, pt, it, nl, ko, 'zh-CN': zhCN, 'zh-TW': zhTW }
let language = 'en'
let numbers = new Intl.NumberFormat(localeFor(language))
let plurals = new Intl.PluralRules(localeFor(language))
export const locale = () => localeFor(language)
export const qty = (n) => numbers.format(n)
// German nouns retain their capitals inside sentences.
export const inlineLabel = (label) => (language === 'de' ? label : label.toLocaleLowerCase(locale()))

// Keep the original period keys used in saved filters and links. The English
// suffix in "1800s" and "1990s" becomes an explicit range in other languages.
export function periodLabel(value) {
  if (value === 'Before 1700') return t('Before 1700')
  if (language === 'en' || !/^\d{4}s$/.test(value)) return value
  const start = Number(value.slice(0, 4))
  return start + '–' + (start + (start < 1900 ? 99 : 9))
}

// One active interface per document. The React owner updates the workspace
// alongside this choice, preserving form state, URLs and catalogue identities.
export function setLanguage(code) {
  language = languageCode(code)
  numbers = new Intl.NumberFormat(locale())
  plurals = new Intl.PluralRules(locale())
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale()
    const guide = document.documentElement.dataset.profile === 'folio-spine-guide'
    document.title = 'Folio · ' + (guide ? t('Spine guide') : t('Logos library'))
  }
  return language
}

// Only app messages enter this lookup. Interpolated data is never translated,
// reparsed as another message or rendered as HTML.
export function messageFor(code, message) {
  const table = translations[code]
  return table && Object.hasOwn(table, message) ? table[message] : message
}
export function t(message, values) {
  const text = messageFor(language, message)
  if (!values) return text
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name])
}

export function plural(n, one, other) {
  return t(plurals.select(n) === 'one' ? one : other, { n: qty(n) })
}

const units = {
  book: [msg('{n} book'), msg('{n} books')],
  resource: [msg('{n} resource'), msg('{n} resources')],
  author: [msg('{n} author'), msg('{n} authors')],
  'new arrival': [msg('{n} new arrival'), msg('{n} new arrivals')],
  series: [msg('{n} book series'), msg('{n} series')],
  group: [msg('{n} group'), msg('{n} groups')],
  shelf: [msg('{n} shelf'), msg('{n} shelves')],
  'saved resource': [msg('{n} saved resource'), msg('{n} saved resources')],
  row: [msg('{n} row'), msg('{n} rows')],
  'duplicate ID': [msg('{n} duplicate ID'), msg('{n} duplicate IDs')],
  'new resource': [msg('{n} new resource'), msg('{n} new resources')],
  'saved local spine': [msg('{n} saved local spine'), msg('{n} saved local spines')],
  spine: [msg('{n} spine'), msg('{n} spines')],
  volume: [msg('{n} volume'), msg('{n} volumes')],
  design: [msg('{n} design'), msg('{n} designs')],
  'matching resource': [msg('{n} matching resource'), msg('{n} matching resources')],
  cover: [msg('{n} cover'), msg('{n} covers')],
  illustration: [msg('{n} illustration'), msg('{n} illustrations')],
  commentary: [msg('{n} commentary'), msg('{n} commentaries')],
  'Study Shelf': [msg('{n} Study Shelf'), msg('{n} Study Shelves')],
}
export const count = (n, noun = 'book') => plural(n, ...units[noun])
