import { readFile, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { styles, byStyle, evidence, matchKey, families, previewBook } from './registry.js'
import { scripture } from '../catalogue.js'

const hex = /^#[a-f0-9]{6}$/i
const volumeNumber = (label) => /^[1-9]\d*[AB]?$/.test(label)
const present = (t) => typeof t === 'string' && t.trim().length > 0
function validPage(value) {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !/\.(?:jpe?g|png|webp|gif|svg|avif)$/i.test(url.pathname)
    )
  } catch {
    return false
  }
}

// Render the actual artwork before replacing either app. A broken layout could
// otherwise prevent the entire guide from opening, even for an unowned set.
async function checkDrawings() {
  const outfile = resolve('local', 'check-bindings-' + randomUUID() + '.mjs')
  await build({
    entryPoints: ['prototype/bindings.jsx'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    packages: 'external',
    jsx: 'automatic',
    outfile,
  })
  try {
    const { SpineArt } = await import(pathToFileURL(outfile))
    for (const s of styles) {
      const names = s.previewNames || evidence(s).names.slice(0, 3)
      for (const [i, title] of names.entries()) {
        const book = previewBook(s, title, i)
        try {
          const svg = renderToStaticMarkup(createElement(SpineArt, { book }))
          if (!svg.includes('<text') || /NaN|Infinity|undefined|<(?:image|img)\b/.test(svg)) {
            throw Error('Expected a self-contained SVG with lettering')
          }
        } catch (error) {
          throw Error('Cannot draw ' + s.id + ' / ' + title, { cause: error })
        }
      }
    }
  } finally {
    await unlink(outfile)
  }
}

export async function validateSpines() {
  // Check against the actual branches used by the SVG renderer.
  const renderers = await Promise.all(
    ['patterns.jsx', 'ornaments.jsx'].map((path) => readFile(new URL(path, import.meta.url), 'utf8'))
  )
  const layouts = new Set([...renderers.join('\n').matchAll(/case ['"]([^'"]+)['"]:/g)].map((m) => m[1]))
  layouts.add('bstWood')
  layouts.add('application')
  if (byStyle.size !== styles.length) throw Error('Duplicate spine identifier')
  for (const s of styles) {
    const ensure = (ok, field) => {
      if (!ok) throw Error('Invalid ' + field + ' in binding ' + s.id)
    }
    ensure(/^[a-z0-9-]+$/.test(s.id), 'identifier')
    ensure([s.name, s.mark, s.press, s.cues].every(present), 'description')
    ensure(layouts.has(s.layout), 'layout')
    ensure(s.finish === undefined || s.finish === 'matte', 'binding finish')
    ensure(s.width >= 24 && s.width <= 64 && s.height >= 195 && s.height <= 280, 'size')
    ensure(
      Object.entries(s.bookWidths || {}).every(
        ([book, width]) => scripture.includes(book) && width >= 24 && width <= 64
      ),
      'volume width'
    )
    ensure(
      Object.entries(s.bookNumbers || {}).every(
        ([book, label]) =>
          scripture.includes(book) &&
          (volumeNumber(label) ||
            (label &&
              typeof label === 'object' &&
              Object.entries(label).every(
                ([chapter, part]) => /^[1-9]\d*$/.test(chapter) && volumeNumber(part)
              )))
      ),
      'printed volume number'
    )
    if (['ivp', 'holman'].includes(s.layout) || s.id === 'interpretation')
      ensure(hex.test(s.band), 'band colour')
    ensure(
      !s.pair || (Object.hasOwn(families, s.pair) && ['OT', 'NT'].includes(s.testament)),
      'companion series'
    )
    ensure(
      [
        s.field,
        s.ink,
        s.accent,
        ...[s.band, s.ntField, s.ntInk, s.ntAccent].filter(Boolean),
        ...(s.alternates || []),
        ...(s.accentVariants || []),
        ...(s.volumeFields || []),
        ...Object.values(s.bookFields || {}),
        ...Object.values(s.bookInks || {}),
        ...Object.values(s.bookAccents || {}),
      ].every((t) => hex.test(t)),
      'colour'
    )
    ensure(
      s.aliases.every(present) && (!s.single || !!s.titles?.length) && (s.titles || []).every(present),
      'matching rule'
    )
    ensure(!s.chart || (Number.isInteger(s.chart) && s.chart > 0 && s.chart <= 75), 'chart position')
    ensure(
      !s.wholeChart || (Number.isInteger(s.wholeChart) && s.wholeChart > 0 && s.wholeChart <= 41),
      'whole-Bible chart position'
    )
    ensure(s.references.length > 0, 'reference count')
    for (const r of s.references) {
      ensure(['spine', 'cover', 'illustration'].includes(r.view), 'reference view')
      ensure(
        r.volumes.length &&
          r.volumes.every(present) &&
          new Set(r.volumes.map(matchKey)).size === r.volumes.length,
        'volume names'
      )
      ensure(r.url ? validPage(r.url) : present(r.source), 'source')
    }
    const samples = evidence(s)
    const previews = s.previewNames || samples.names.slice(0, 3)
    ensure(
      previews.length > 0 &&
        previews.length <= 3 &&
        new Set(previews).size === previews.length &&
        previews.every((name) => samples.names.includes(name)),
      'preview volumes'
    )
    for (const key of ['previewLabels', 'previewAuthors', 'previewTestaments']) {
      if (s[key]) ensure(s[key].length <= previews.length && s[key].every(present), key)
    }
    ensure(!s.spineTitle || (s.single && present(s.spineTitle)), 'short title')
  }
  const total = styles.reduce((n, s) => n + evidence(s).count, 0)
  const chart = new Set(styles.map((s) => s.chart).filter(Boolean))
  const whole = new Set(styles.map((s) => s.wholeChart).filter(Boolean))
  if (chart.size !== 75 || whole.size !== 41) throw Error('A chart entry is missing a design')
  await checkDrawings()
  console.log(
    `Checked ${styles.length} spine designs · ${total} volume references · ${chart.size} series and ${whole.size} whole-Bible chart entries.`
  )
}
