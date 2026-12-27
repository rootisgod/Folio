import { msg } from './languages.js'
import { memo, createContext, useContext } from 'react'
import { digest } from './catalogue.js'
import { findStyle, palette, testamentOf, printedVolume } from './spines/registry.js'
import { ReferenceArt } from './spines/patterns.jsx'
import { CoverImage, EstimatedSpine, CoverStrips } from './covers.jsx'

// A binding belongs to a resource. Its selection never depends on the current filter or screen position.
const foil = '#f2d497',
  cream = '#fbf1d4',
  black = '#1b2831'
const cloth = [
  '#7b2927',
  '#193d42',
  '#2e475a',
  '#58362c',
  '#314d34',
  '#272f4d',
  '#673540',
  '#ad5230',
  '#44535b',
  '#284556',
  '#413444',
  '#2f5450',
  '#804624',
  '#873d31',
  '#30352c',
  '#5d3c29',
]
const seriesBindings = [
  [/Loeb Classic/i, 'classic', '#136646', foil, 'LCL', 'HUP', 32, 209],
  [/Classics of Western/i, 'panel', '#772b25', foil, 'CWS', 'P', 36, 231],
  [/Christian Origins and the Question/i, 'band', '#26475c', '#fff5e7', 'COQG', 'SPCK', 46, 259],
  [/Early Church Fathers/i, 'classic', '#3f3431', foil, 'ECF', '✦', 42, 249],
]
const specials = {
  'LLS:1.0.710': ['bible', '#222d38', foil, 'ESV', 'C', 54, 258, 'Holy Bible'],
  'LLS:1.0.171': ['bible', '#414035', foil, 'NLT', 'T', 50, 256, 'Holy Bible'],
  'LLS:CROSSOFCHRIST': ['cross', '#9d2724', cream, '', 'IVP', 43, 240, 'The Cross of Christ'],
  'LLS:SURPRISEDHOPE': ['sky', '#27546d', cream, '', 'SPCK', 41, 233, 'Surprised by Hope'],
  'LLS:SIMPLYCHRISTIAN': ['sky', '#497b8b', cream, '', 'SPCK', 38, 225, 'Simply Christian'],
  'LLS:7.0.1': ['classic', '#68342f', foil, '✧', '', 42, 229, 'Confessions'],
  'LLS:10.10.1': ['classic', '#2c473d', foil, '✦', '', 38, 219, 'The Pilgrim’s Progress'],
  'LLS:20.20.1': ['classic', '#473948', foil, '✠', '', 38, 223, 'The Imitation of Christ'],
  'LLS:14.0.1': ['panel', '#222e39', foil, 'NBD', 'IVP', 54, 257, 'New Bible Dictionary'],
  'LLS:LBD': ['band', '#9e4729', '#f8ecd7', 'LBD', 'L', 52, 250, 'Lexham Bible Dictionary'],
  'LLS:CARTABIBLEATLAS': ['niv', '#c9ac77', black, 'CARTA', 'C', 52, 265, 'The Carta Bible Atlas'],
  'LLS:STTHISELTON': ['classic', '#372e34', foil, '✦', 'E', 48, 248, 'Systematic Theology'],
}
const imprints = [
  [/Inter-Varsity|IVP/i, 'IVP', '#115657'],
  [/Eerdmans/i, 'E', '#28445d'],
  [/Lexham/i, 'L', '#78402b'],
  [/Tyndale/i, 'T', '#153b59'],
  [/Zondervan/i, 'Z', '#353035'],
  [/Crossway/i, 'C', '#811e23'],
  [/B&H|Holman/i, 'B&H', '#293648'],
  [/SPCK/i, 'SPCK', '#294958'],
  [/Westminster/i, 'WJK', '#5c4442'],
  [/Baker/i, 'Baker', '#452d25'],
]
export const SpinePhotos = createContext(new Map())
export const BindingChoices = createContext({})
export function availableStyles(book) {
  const kind = binding(book).kind
  const options = { auto: msg('Series design') }
  if (kind === 'tyndale')
    Object.assign(options, { pattern: msg('Patterned IVP'), tyndaleBand: msg('Colour panels') })
  if (kind === 'bstWood')
    Object.assign(options, { bstWood: msg('Walnut and gold'), bstColour: msg('Colour edition') })
  if (kind === 'application') Object.assign(options, { niv: msg('Parchment') })
  return {
    ...options,
    navy: msg('Midnight cloth'),
    wine: msg('Burgundy leather'),
    green: msg('Green cloth'),
    sand: msg('Ochre paperback'),
  }
}
function seriesChoice(book, choices) {
  return book.series && Object.hasOwn(choices, book.series) ? choices[book.series] : 'auto'
}

export function protectedSpine(book, photos, choices) {
  if (photos.has(book.id)) return 'photo'
  if (seriesChoice(book, choices) !== 'auto') return 'custom'
  return binding(book).builtIn
}

export function useSpineSource(book) {
  const photos = useContext(SpinePhotos)
  const source = protectedSpine(book, photos, useContext(BindingChoices))
  const strip = useContext(CoverStrips).get(book.id)
  return { photo: photos.get(book.id), source, strip: !source && strip }
}

function useDesign(book) {
  const choice = seriesChoice(book, useContext(BindingChoices))
  const art = binding(book)
  const custom = {
    navy: ['panel', '#1b3249', foil],
    wine: ['classic', '#682925', foil],
    green: ['panel', '#18463d', cream],
    sand: ['modern', '#a65726', cream],
    niv: ['niv', '#dfcdab', black],
  }[choice]
  if (custom) return { ...art, kind: custom[0], bg: custom[1], fg: custom[2] }
  let kind = art.kind
  if (kind === 'tyndale' && ['pattern', 'tyndaleBand'].includes(choice)) kind = choice
  if (kind === 'bstWood' && choice === 'bstColour') kind = choice
  if (kind === 'pattern') return { ...art, bg: '#2b3024', kind }
  return { ...art, kind }
}
// Printed set numbering, keyed by the first biblical book covered. Revised volumes
// and separately exported Bible texts stay with the same subject.
const tyndaleVolumes = [
  1, 2, 3, 4, 5, 6, 7, 7, 8, 8, 9, 9, 10, 11, 12, 12, 13, 14, 15, 17, 18, 19, 20, 21, 21, 22, 23, 24, 25, 25,
  26, 26, 26, 27, 27, 27, 28, 28, 28, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 13, 14, 14, 14, 12, 15, 16,
  17, 18, 19, 19, 19, 18, 20,
]
const covers = new WeakMap()
function readableTitle(b, style) {
  if (b.previewStyle) return b.title
  if (style?.single) return style.spineTitle || style.name.replace(/^The /, '')
  if (style?.id === 'feasting') return b.title.split(': ').at(-1).replace('Volume', 'Vol.')
  if (['ivpback', 'lexham-context', 'fortress', 'open'].includes(style?.id)) {
    const test = testamentOf(b)
    if (test) return test === 'OT' ? 'Old Testament' : 'New Testament'
  }
  if (['jfb', 'whedon', 'wesley', 'exploring', 'lectionary', 'kd'].includes(style?.id)) {
    const label = b.title
      .split(/: |\.—/)
      .at(-1)
      .replace(/\s+\(The .* Readings\)$/, '')
      .replace(/^The /, '')
    if (label.length < 35) return label
  }
  if (['nte', 'ote'].includes(style?.id)) {
    return b.title
      .replace(/^Paul for Everyone[:,]\s*/i, '')
      .replace(/ for Everyone/i, '')
      .replace(/: .+$/, '')
      .replace(/,? Part /, ' · ')
      .replaceAll(' and ', ' & ')
  }
  if (style?.id === 'tntc' && /pastoral epistles/i.test(b.title)) return 'Pastoral Epistles'
  if (style?.id === 'tntc' && /letters of john/i.test(b.title)) return 'Letters of John'
  const compact = b.title
    .replace(/^Paul for Everyone, /i, '')
    .replace(/, Volume (\d+)/gi, ', Vol. $1')
    .replace(/\s+\(.*?\)$/, '')
    .replace(/: (?:An? |The |[A-Z]).*$/, '')
    .replace(/,? (?:Second|Third|Fourth|Revised) Edition$/i, '')
  if (
    b.series &&
    b.commentary &&
    b.scriptures.length === 1 &&
    !/\d+[–\-:]\d+|sermon on|part |vol\.|volume /i.test(compact)
  )
    return b.scriptures[0]
  if (b.commentary && b.scriptures.length === 2 && !/\d+[–\-:]\d+|part |vol\.|volume /i.test(compact)) {
    const [first, second] = b.scriptures
    if (first.startsWith('1 ') && second === '2 ' + first.slice(2)) return '1 & ' + second
  }
  if (b.commentary && b.scriptures.length > 1 && compact.length > 28)
    return b.scriptures[0] + ' – ' + b.scriptures.at(-1)
  const title = compact.replace(/^The Message of /i, '').replace(' and ', ' & ')
  if (title.length > 36 && b.short && b.short.length < 33) return b.short
  return title.length > 39 ? title.slice(0, 38).replace(/\s+\S*$/, '') + '…' : title
}
export function binding(b) {
  if (covers.has(b)) return covers.get(b)
  const s = b.series ? digest(b.series) : b.hash
  const profile = findStyle(b)
  const colors = profile && palette(profile, b)
  const set = seriesBindings.find(([re]) => re.test(b.series))
  const publisher = imprints.find(([re]) => re.test(b.publishers.join(' ')))
  const classic = +(b.year.slice(0, 4) || 2026) < 1920
  const ink = publisher && s % 3 === 0 ? publisher[2] : cloth[s % cloth.length]
  const type = classic
    ? 'classic'
    : b.type === 'Bible'
      ? 'bible'
      : ['panel', 'classic', 'band', 'modern', 'plain', 'plain', 'modern'][s % 7]
  const mark =
    b.short && b.type === 'Bible'
      ? b.short.split(' ')[0].slice(0, 6)
      : b.series?.match(/[A-Z]/g)?.slice(0, 5).join('') || ''
  const size = /Bible$|Dictionary|Encyclopedia|Systematic/.test(b.type) ? 8 : 0
  const def = [
    type,
    ink,
    classic || /classic|bible|panel/.test(type) ? foil : cream,
    mark,
    publisher?.[1] || b.publishers[0]?.[0] || '✦',
    32 + (s % 12) + size,
    214 + (s % 37) + size,
  ]
  const reference = profile && [
    profile.layout,
    colors.field,
    colors.ink,
    profile.mark,
    profile.press,
    profile.bookWidths?.[b.scriptures[0]] ?? profile.width,
    profile.height,
  ]
  const known = reference || specials[b.id] || set?.slice(1)
  const individual = profile ? profile.single : specials[b.id]
  const [kind, bg, fg, emblem, press, width, h, custom] = known || def
  const title = custom || readableTitle(b, profile)
  const w = (b.textVolume ? Math.max(29, width - 6) : width) + (b.series ? (b.hash % 5) - 2 : 0)
  const surname = b.authors[0]?.split(',')[0] || ''
  const author = surname.length > 16 ? surname.split(' ').at(-1) : surname
  const design = {
    kind,
    bg,
    fg,
    emblem,
    press,
    w,
    h,
    title,
    author,
    profile,
    accent: colors?.accent,
    builtIn: known ? (individual ? 'book' : 'series') : null,
  }
  covers.set(b, design)
  return design
}

const serif = 'Newsreader, Georgia, serif',
  sans = 'DM Sans, Arial, sans-serif'
const ctx = typeof document !== 'undefined' && document.createElement('canvas').getContext('2d')
function letter(str, x, y, sz, span, color, options = {}) {
  if (!str) return null
  const { caps = false, weight = 600, font = serif, space = 0, vertical = false, start = false } = options
  const value = caps ? String(str).toUpperCase() : String(str)
  if (ctx) ctx.font = `${options.italic ? 'italic ' : ''}${weight} ${sz}px ${font}`
  const length = (ctx ? ctx.measureText(value).width : sz * 0.6 * value.length) + space * value.length
  return (
    <text
      transform={`translate(${x},${y}) rotate(${vertical ? 90 : 0})`}
      y={sz * (font === sans ? 0.33 : 0.29)}
      textAnchor={start ? 'start' : 'middle'}
      fontFamily={font}
      fontStyle={options.italic ? 'italic' : undefined}
      fontSize={sz}
      fontWeight={weight}
      fill={color}
      letterSpacing={space}
      textLength={length > span ? span : undefined}
      lengthAdjust="spacingAndGlyphs"
    >
      {value}
    </text>
  )
}
function Seal({ x, y, c, shape }) {
  return (
    <g transform={`translate(${x},${y})`} fill="none" stroke={c} strokeWidth=".95">
      {shape === 0 ? (
        <path d="M0 -10V10M-6 -4H6M-1 -10H1M-1 10H1" strokeWidth="1.9" />
      ) : shape === 1 ? (
        <>
          <circle r="7" />
          <circle r="5" />
          <path d="M-8 0H8M0-8V8M-5 -5L5 5M5 -5L-5 5" />
        </>
      ) : (
        <>
          <path d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1 -8 0Q-1-1 0-10Z" fill={c} />
          <path d="M-5 -5L5 5M-5 5L5 -5" />
        </>
      )}
    </g>
  )
}
function Bands({ y, w, ink }) {
  return (
    <g>
      <rect width={w} height="3" y={y - 1} fill="#0004" />
      <path d={`M0 ${y}h${w}M0 ${y + 4}h${w}`} stroke={ink} strokeWidth=".9" />
      <path d={`M0 ${y + 1.5}h${w}`} stroke="#fff3" strokeWidth="1.2" />
    </g>
  )
}
export const SpineArt = memo(function SpineArt({ book: b, preview }) {
  const design = useDesign(b)
  const { photo, strip: applied } = useSpineSource(b)
  const strip = applied && (preview || applied)
  if (photo) return <img className="spine-photo" alt="" draggable={false} src={photo} />
  const { kind, bg, emblem, press, w, h, title, author } = design,
    fg = strip ? 'currentColor' : design.fg,
    x = w / 2
  const rect = (y, height, fill) => <rect y={y} height={height} width={w} fill={fill} />
  const word = (s, y, size = 12, c = fg, o = {}) => letter(s, x, y, size, w - 6, c, o)
  const along = (s, pos, y1, y2, size, c = fg, o = {}) => {
    const span = y2 - y1,
      opts = { vertical: true, ...o }
    if (
      s === title &&
      pos === x &&
      !['pattern', 'bstWood', 'bible'].includes(kind) &&
      s.length > 21 &&
      s.includes(' ')
    ) {
      const cuts = Array.from(s.matchAll(/ /g), (m) => m.index)
      const middle = cuts.sort((a, b) => Math.abs(a - s.length / 2) - Math.abs(b - s.length / 2))[0]
      const sz = Math.min(size, w * 0.36)
      return (
        <>
          {letter(s.slice(0, middle), pos + sz * 0.52, (y1 + y2) / 2, sz, span, c, opts)}
          {letter(s.slice(middle + 1), pos - sz * 0.52, (y1 + y2) / 2, sz, span, c, opts)}
        </>
      )
    }
    return letter(s, pos, (y1 + y2) / 2, size, span, c, opts)
  }
  const upper = { caps: true, font: sans, space: 1, weight: 700 }
  const print = word(press, h - 15, press.length < 2 ? 15 : 10, fg, { weight: 700, space: 0.3 })
  let art
  if (design.profile && kind === design.profile.layout && !['application', 'bstWood'].includes(kind)) {
    const volume =
      kind === 'tyndale'
        ? b.rank === 18 && !/psalms (?:1|7)/i.test(title)
          ? '15–16'
          : tyndaleVolumes[b.rank] || (/pastoral/i.test(title) ? 14 : null)
        : printedVolume(design.profile, b)
    art = (
      <ReferenceArt
        design={design}
        book={b}
        tools={{ rect, word, along, letter, x, sans, serif, upper, print, volume }}
      />
    )
  } else
    switch (kind) {
      case 'pattern': {
        const n = tyndaleVolumes[b.rank]
        const tint = ['#f3df8a', '#e8d988', '#f1eec9', '#e6df91', '#f6e785'][b.hash % 5]
        art = (
          <>
            {Array.from({ length: 15 }, (_, i) => (
              <g
                key={i}
                fill="none"
                transform={`translate(${i % 2 ? -10 : 0},${i * 17})`}
                stroke="#a29876"
                strokeOpacity=".60"
              >
                <path d="M-10 1L4 -6 18 1 5 8ZM8 9L19 3 27 15 16 20ZM20 0L34 -7 50 0 35 8ZM32 10L45 3 53 14 40 20Z" />
                <path d="M-8 1L4 -4 15 1 5 6ZM22 0L34 -5 46 0 35 6Z" strokeWidth=".65" />
              </g>
            ))}
            <rect x={x - 10} y="10" width="20" height="31" fill={tint} />
            {letter(n ? String(n) : b.rank < 39 ? 'OT' : 'NT', x, 23, 17, 17, '#1c1d16')}
            <path d={`M${x - 7} 33h14`} stroke="#403621" strokeWidth=".7" />
            <rect x="6" width={w - 12} y={51} height={h - 59} fill="#f6f2df" />
            {along(title, x, 56, 155, 16, '#232620', { caps: true, weight: 570 })}
            {along(author, x, 162, h - 40, 10, '#302b22', { caps: true, weight: 540 })}
            {along(b.textVolume ? 'TEXT' : 'IVP', x, h - 33, h - 11, 11, '#292a24', { weight: 720 })}
          </>
        )
        break
      }
      case 'tyndaleBand': {
        const old = design.profile?.testament === 'OT'
        const vintage = old && +b.year < 2000
        const hue = bg
        art = (
          <>
            {rect(0, h, vintage ? hue : '#1d2428')}
            {Array.from({ length: 25 }, (_, i) => (
              <path
                key={i}
                d={`M-1 ${i * 10}l10 -9 10 9 10 -9 10 9`}
                stroke="#cbac69"
                strokeOpacity={vintage ? 0.37 : 0.11}
                fill="none"
              />
            ))}
            {rect(32, 129, vintage ? '#f1ebd3' : hue)}
            {word(old ? 'TOTC' : 'TNTC', 18, 10, foil, upper)}
            {along(title, x, 39, 156, 16.4, vintage ? '#102e2b' : '#fff5db', { font: sans, weight: 700 })}
            {along(author, x, 165, 205, 10.5, cream, { font: sans })}
            {b.textVolume ? (
              <>
                {rect(h - 28, 28, foil)}
                {word('TEXT', h - 14, 10, '#212d25', upper)}
              </>
            ) : (
              <>
                {rect(h - 27, 1, foil)}
                {word('IVP', h - 14, 12, foil)}
              </>
            )}
          </>
        )
        break
      }
      case 'application': {
        const shade = ['#8f2319', '#285841', '#283d68', '#392541'][b.rank % 4]
        art = (
          <>
            {word('THE', 17, 11, '#935023', { space: 3, weight: 600 })}
            {word('NIV', 36, 26, shade, { weight: 680 })}
            {along('APPLICATION COMMENTARY', x + 7, 54, h - 54, 17, '#b35818', {
              caps: true,
              weight: 560,
              space: 0.6,
            })}
            {along(title, x - 10, 54, h - 54, 13.5, shade, { weight: 630 })}
            <rect x="4" width={w - 8} y={h - 46} height="18" fill="#1f1e22" />
            {word(author, h - 37, 9, '#fff', upper)}
            {word('Z', h - 14, 16, '#ae7715', { weight: 820 })}
          </>
        )
        break
      }
      case 'niv':
        art = (
          <>
            {rect(0, 4, '#6b2e20')}
            {word(emblem, 21, 13, '#733926')}
            <g transform={`translate(${x},51)`} stroke="#925f25" strokeWidth="1.2">
              {Array.from({ length: 24 }, (_, i) => (
                <path key={i} transform={`rotate(${i * 15})`} d="M0 -8v-7" />
              ))}
              <circle r="7" fill="#c89335" />
            </g>
            {along(title, x, 74, h - 77, 18, fg, { weight: 700 })}
            {along(author, x, h - 72, h - 30, 11, '#6b3221', upper)}
            {rect(h - 25, 25, '#723824')}
            {word(press, h - 13, 13, cream)}
          </>
        )
        break
      case 'bstWood': {
        art = (
          <>
            {Array.from({ length: 15 }, (_, i) => (
              <path
                key={i}
                stroke={i % 2 ? '#552412aa' : '#f2bb6c55'}
                opacity=".4"
                strokeWidth=".65"
                fill="none"
                d={`M${i * 3} 0q-5 37 -1 82t-2 78t3 72`}
              />
            ))}
            <rect x={x - 6.5} y={4} width="13" height="33" fill="#271d1a" />
            {['B', 'S', 'T'].map((l, i) => (
              <g key={l}>{word(l, 12 + i * 9, 10, cream)}</g>
            ))}
            {along(title, x, 43, h - 85, 16, '#ffe5a7', { caps: true, weight: 740 })}
            {along(author, x, h - 79, h - 36, 12.5, '#eeb771', { caps: true, weight: 640 })}
            <rect x={x - 7} width="14" y={h - 30} height="26" fill="#261f19" />
            {along('IVP', x, h - 28, h - 6, 11, cream)}
          </>
        )
        break
      }
      case 'bstColour': {
        const shade = [
          '#264559',
          '#157882',
          '#813e25',
          '#a35128',
          '#77643a',
          '#3c5b3e',
          '#922e27',
          '#474666',
        ][b.hash % 8]
        art = (
          <>
            {rect(0, h, shade)}
            {Array.from({ length: 13 }, (_, i) => (
              <path
                key={i}
                fill={i % 2 ? '#ffd35d20' : '#18132a29'}
                d={`M0 ${i * 17 + 4}q11 16 43 -4l-4 14q-25 12 -40 0Z`}
              />
            ))}
            {rect(0, 35, '#183f57')}
            {word('BST', 19, 12, '#fff', upper)}
            {along('The Message of', x + 7, 43, h - 72, 10, '#fff', { weight: 500, font: sans })}
            {along(title, x - 6, 43, h - 72, 15.4, '#fff', { weight: 800, font: sans })}
            {along(author, x, h - 66, h - 28, 10, '#fff', upper)}
            {print}
          </>
        )
        break
      }
      case 'sky':
        art = (
          <>
            {rect(h - 84, 84, '#c18949')}
            <path d={`M0 ${h - 68}q17 9 ${w} -17v-13q-19 8 -${w} 21Z`} fill="#f8e6b7" opacity=".84" />
            {rect(h - 37, 37, '#183547')}
            {along(title, x, 10, h - 101, 17, fg, { weight: 680 })}
            {along(author, x, h - 77, h - 42, 12, '#222a2d', upper)}
            {print}
          </>
        )
        break
      case 'bible':
        art = (
          <>
            <Bands y={10} w={w} ink={fg} />
            <Bands y={h - 19} w={w} ink={fg} />
            <Seal x={x} y={42} c={fg} shape={0} />
            {along(title, x, 61, h - 69, 20, fg, { caps: true, space: 1.7 })}
            <Bands y={h - 61} w={w} ink={fg} />
            {word(emblem, h - 39, 15, fg, { space: 1 })}
          </>
        )
        break
      case 'panel':
      case 'classic': {
        const panel = kind === 'panel'
        art = (
          <>
            <Bands y={8} w={w} ink={fg} />
            <Bands y={h - 13} w={w} ink={fg} />
            {emblem ? word(emblem, 29, 11, fg, upper) : <Seal x={x} y={29} c={fg} shape={b.hash % 3} />}
            {panel && rect(43, h - 88, strip ? '#16070326' : '#16070364')}
            <Bands y={41} w={w} ink={fg} />
            {along(title, author ? x + 5 : x, 53, h - 52, Math.min(17, w * 0.41), fg, {
              caps: panel || title.length < 15,
              space: 0.65,
              weight: 600,
            })}
            {author && along(author, x - 9, 53, h - 52, 9.5, fg, { ...upper, space: 1.2, weight: 500 })}
            <Bands y={h - 46} w={w} ink={fg} />
            {press ? (
              word(press, h - 27, 12, fg, { weight: 750 })
            ) : (
              <Seal x={x} y={h - 28} c={fg} shape={1} />
            )}
          </>
        )
        break
      }
      case 'cross':
        art = (
          <>
            {rect(0, 42, '#f5e1b7')}
            <Seal x={x} y={22} c="#6e271d" shape={0} />
            {along(title, x + 6, 50, h - 40, 18, cream, { weight: 750 })}
            {along('John Stott', x - 10, 52, h - 44, 11, cream, upper)}
            {print}
          </>
        )
        break
      case 'band':
      case 'modern':
        art = (
          <>
            {rect(8, 35, cream)}
            {word(emblem || press || '✦', 26, 12, strip ? '#30231c' : bg, upper)}
            {along(title, x, 50, h - 72, 16.5, fg, { font: kind === 'band' ? serif : sans, weight: 750 })}
            {along(author, x, h - 68, h - 30, 11, fg, upper)}
            {rect(h - 27, 2, cream)}
            {print}
          </>
        )
        break
      default:
        art = (
          <>
            {rect(5, 1, fg)}
            {rect(10, 1, fg)}
            <Seal x={x} y={29} c={fg} shape={b.hash % 3} />
            {along(title, x, 46, h - 70, 17)}
            {along(author, x, h - 66, h - 30, 11, fg, upper)}
            {print}
          </>
        )
    }
  if (strip)
    return (
      <EstimatedSpine strip={strip} w={w} h={h}>
        {art}
      </EstimatedSpine>
    )
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      width="100%"
      height="100%"
      className="spine-art"
      data-finish={kind === design.profile?.layout ? design.profile.finish : undefined}
    >
      {rect(0, h, bg)}
      {art}
    </svg>
  )
})
export function Cover({ book, image, children }) {
  const { bg, fg, emblem, press } = useDesign(book)
  return (
    <div className="cover" style={{ backgroundColor: bg, color: fg }}>
      <span>{emblem || '✦'}</span>
      <strong>{book.title.split(':')[0]}</strong>
      <small>{book.authors[0]?.split(',')[0] || press}</small>
      {image && <CoverImage image={image} />}
      {children}
    </div>
  )
}
