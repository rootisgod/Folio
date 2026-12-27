import { t, count, qty } from '../i18n.js'
import { memo, useMemo, useState, useEffect } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  Printer,
  Search,
  X,
} from 'lucide-react'
import { rich, Mark, Modal } from '../ui.jsx'
import { AppearanceButton, LanguagePicker, Version } from '../appearance.jsx'
import { msg, languageCode } from '../languages.js'
import { readPreferences } from '../preferences.js'
import { SpineArt, binding } from '../bindings.jsx'
import { fold, unique, natural } from '../catalogue.js'
import {
  styles,
  byStyle,
  chartUrl,
  wholeUrl,
  catalogueUrl,
  families,
  evidence,
  previewBook,
  findStyle,
} from './registry.js'
import './guide.css'

const featured = ['totc', 'tntc', 'pntc', 'bst', 'nivac', 'nac']
const records = styles.map((s) => {
  const samples = evidence(s)
  const keywords = fold(
    [
      s.name,
      s.mark,
      s.id,
      s.press,
      s.cues,
      ...(s.aliases || []),
      ...(s.titles || []),
      ...(families[s.pair] || []),
      ...samples.names,
      ...s.references.map((r) => r.by),
      ...(s.previewAuthors || []),
    ].join(' ')
  )
  const books = (s.previewNames || samples.names.slice(0, 3)).map((name, i) => previewBook(s, name, i))
  return { s, samples, keywords, books }
})
const seriesCount = records.filter((r) => !r.s.single).length
const chartCount = new Set(styles.map((s) => s.chart).filter(Boolean)).size
const volumes = records.reduce((n, r) => n + r.samples.count, 0)
const byId = new Map(records.map((row) => [row.s.id, row]))
const sorted = [...records].sort(
  (a, b) => (featured.indexOf(a.s.id) + 1 || 99) - (featured.indexOf(b.s.id) + 1 || 99)
)
const filters = {
  all: msg('All designs'),
  sets: msg('Series only'),
  titles: msg('Individual works'),
  spines: msg('Spine references'),
  covers: msg('Cover studies'),
  three: msg('3+ volumes'),
  shelf: msg('3+ spines'),
  draft: msg('Needs more evidence'),
  chart: msg('Series chart'),
  whole: msg('Whole-Bible chart'),
}
function selected(row, mode) {
  const { s, samples: e } = row
  if (mode === 'sets') return !s.single
  if (mode === 'titles') return !!s.single
  if (mode === 'spines') return e.spines > 0
  if (mode === 'covers') return e.covers > 0 && !e.spines
  if (mode === 'three') return !s.single && e.count >= 3
  if (mode === 'shelf') return !s.single && e.spines >= 3
  if (mode === 'draft') return e.draft
  if (mode === 'chart') return !!s.chart
  if (mode === 'whole') return !!s.wholeChart
  return true
}

function libraryIndex(lib) {
  const owned = new Map(),
    missing = new Map()
  let matched = 0,
    total = 0
  for (const b of lib?.books || []) {
    const s = findStyle(b)
    if (b.commentary) total++
    if (s) {
      if (!owned.has(s.id)) owned.set(s.id, [])
      owned.get(s.id).push(b)
      if (b.commentary) matched++
    } else if (b.commentary) {
      const key = b.series || b.title
      if (!missing.has(key)) missing.set(key, [])
      missing.get(key).push(b)
    }
  }
  for (const list of owned.values()) list.sort(natural)
  return { owned, missing, matched, total }
}

const SampleRow = memo(function SampleRow({ books, large = false }) {
  return (
    <span className={'sg-row' + (large ? ' sg-row-large' : '')} aria-hidden="true">
      {books.map((b) => {
        const { w, h } = binding(b),
          scale = large ? 1.08 : 0.615
        return (
          <span key={b.id} className="mini-spine" style={{ width: w * scale, height: h * scale }}>
            <SpineArt book={b} />
          </span>
        )
      })}
    </span>
  )
})
function Palette({ s, full = false }) {
  const colours = unique([
    s.field,
    s.ink,
    s.accent,
    s.band,
    s.ntField,
    s.ntInk,
    s.ntAccent,
    ...(s.alternates || []),
    ...(s.accentVariants || []),
    ...Object.values(s.bookFields || {}),
    ...Object.values(s.bookAccents || {}),
    ...Object.values(s.bookInks || {}),
    ...(s.volumeFields || []),
  ])
  return (
    <span className={full ? 'sg-palette detailed' : 'sg-palette'}>
      {colours.slice(0, full ? colours.length : 5).map((c) => (
        <span key={c} title={c}>
          <i style={{ background: c }} />
          {full ? c.toUpperCase() : null}
        </span>
      ))}
    </span>
  )
}
const sourceType = ({ spines, covers, illustrations }) =>
  [
    spines && count(spines, 'spine'),
    covers && count(covers, 'cover'),
    illustrations && count(illustrations, 'illustration'),
  ]
    .filter(Boolean)
    .join(' · ')
const GuideCard = memo(function GuideCard({ row, amount, choose }) {
  const { s, samples, books } = row
  return (
    <button
      className="sg-card"
      onClick={() => choose(s.id)}
      aria-label={t('Inspect {name}', { name: s.name })}
    >
      <SampleRow books={books} />
      <span className="sg-info">
        <span className="sg-kicker">
          {s.mark}
          <span> / </span>
          {s.single ? t('Work') : count(samples.count, 'volume')}
        </span>
        <strong>{s.name}</strong>
        <Palette s={s} />
        <span className={'sg-note' + (samples.draft ? ' draft' : '')}>
          {samples.draft ? t('Draft') + ' · ' : ''}
          {sourceType(samples)}
          {!samples.spines && samples.covers > 0 ? ' · ' + t('Cover study') : ''}
        </span>
        {!!amount && <span className="sg-owned">{t('{books} in library', { books: count(amount) })}</span>}
      </span>
      <ChevronRight className="sg-more" />
    </button>
  )
})

function CopyRequest({ name, kind = 'series', existing = false }) {
  const [status, setStatus] = useState('')
  const prompt =
    kind === 'book'
      ? existing
        ? t('Refine the book design for {name}.', { name: JSON.stringify(name) })
        : t('Add the book design for {name}.', { name: JSON.stringify(name) })
      : existing
        ? t('Refine the series design for {name}.', { name: JSON.stringify(name) })
        : t('Add the series design for {name}.', { name: JSON.stringify(name) })
  const value =
    '$folio-spines ' +
    (name ? prompt : t('Add the series design shown in my photo.')) +
    ' ' +
    t(
      'Use the photo as a visual reference, draw original spines and update Folio and the spine guide. Keep the photo private.'
    )
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }
  return (
    <div className="sg-copy">
      <button className="btn light" onClick={copy}>
        {status === 'copied' ? <Check /> : <Copy />}
        {status === 'copied' ? t('Request copied') : t('Copy request')}
      </button>
      {status === 'manual' && (
        <label>
          {t('Copy this text into Codex and attach your reference.')}
          <textarea rows={4} readOnly onFocus={(e) => e.target.select()} value={value} />
        </label>
      )}
      <span role="status">{status === 'copied' ? t('Paste into Codex and attach a photo.') : ''}</span>
    </div>
  )
}
function SourceLink({ href, children }) {
  return (
    <a className="sg-link" href={href} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight />
    </a>
  )
}
function GuideHelp({ close }) {
  return (
    <Modal label={t('Add a design')} panel="sg-help" close={close}>
      <p className="sg-kicker">{t('Folio · Reference library')}</p>
      <h2>{t('Add or refine a design')}</h2>
      <p>
        {rich(
          'Send a photo to Codex with {skill}. Include the series name if the label is hard to read. A book you don’t own yet works too.',
          { skill: <code>$folio-spines</code> }
        )}
      </p>
      <p>
        {t(
          'A straight-on shelf photo of three different volumes is ideal. One clear spine or cover is enough to start a draft. The guide keeps the design notes and draws the pattern locally.'
        )}
      </p>
      <CopyRequest />
      <hr />
      <p>
        {rich(
          'Best Bible Commentaries provided the {series} and the {whole}. The {catalogue}, publishers and booksellers supplied visual references. Open a design to see its sources.',
          {
            series: <SourceLink href={chartUrl}>{t('series list')}</SourceLink>,
            whole: <SourceLink href={wholeUrl}>{t('whole-Bible chart')}</SourceLink>,
            catalogue: <SourceLink href={catalogueUrl}>{t('Best Commentaries catalogue')}</SourceLink>,
          }
        )}
      </p>
      <p>
        {t(
          'Counts refer to different volumes. A single photo can show several books. A volume seen from both angles appears in both view counts but only once in its volume count. A cover study estimates the spine from the cover. Series with fewer than three examples are marked as drafts.'
        )}
      </p>
    </Modal>
  )
}
function DesignDetails({ row, owned, close, navigate, inspect, choose }) {
  const { s, books, samples } = row
  const groups = unique(owned?.map((b) => b.series) || [])
  const companion = s.pair && styles.find((t) => t.pair === s.pair && t.id !== s.id)
  return (
    <Modal label={s.name} panel="sg-details" close={close}>
      <div className="sg-feature">
        <SampleRow books={books} large />
        <div>
          <div className="sg-kicker">
            {s.mark} · {s.single ? t('Individual work') : count(samples.count, 'volume')}
            {samples.draft ? ' · ' + t('Draft') : ''}
          </div>
          <h2>{s.name}</h2>
          <p>{s.cues}</p>
          <Palette s={s} full />
          <p className="sg-source-count">{sourceType(samples)}</p>
          {!samples.spines && (
            <p className="muted">
              {samples.illustrations
                ? t('Drawn from a printed illustration.')
                : t('Inferred from cover art. The printed spine may differ.')}
            </p>
          )}
          {samples.draft && (
            <p className="sg-draft">{t('A clear shelf photo would help confirm this design.')}</p>
          )}
        </div>
      </div>
      {owned?.length > 0 && (
        <div className="sg-actions">
          {groups.length ? (
            groups.map((series) => (
              <button
                key={series}
                className="btn"
                onClick={() => navigate('all', 'series', { focus: series })}
              >
                <BookOpen />
                {groups.length > 1 ? series : t('View series on shelf')}
              </button>
            ))
          ) : (
            <button
              className="btn"
              onClick={() => {
                close()
                inspect(owned[0])
              }}
            >
              <BookOpen />
              {t('View book')}
            </button>
          )}
          <span>{count(owned.length, 'matching resource')}</span>
        </div>
      )}
      <section className="sg-sources">
        <h3>{t('Reference volumes')}</h3>
        {s.references.map((r, i) => (
          <div className="sg-source" key={i}>
            <span>
              {{ cover: t('Cover'), spine: t('Spine'), illustration: t('Illustration') }[r.view] || r.view}
            </span>
            <span>
              {r.volumes.join(' · ')}
              {r.by ? ' — ' + r.by : ''}
            </span>
            {r.url ? (
              <SourceLink href={r.url}>{new URL(r.url).hostname.replace(/^www\./, '')}</SourceLink>
            ) : (
              <span>{r.source}</span>
            )}
          </div>
        ))}
        {s.chart && (
          <p className="muted">
            {t('Listed in the')}{' '}
            <SourceLink href={chartUrl}>{t('Best Bible Commentaries comparison chart')}</SourceLink>
          </p>
        )}
        {s.wholeChart && (
          <p className="muted">
            {t('Listed in the')}{' '}
            <SourceLink href={wholeUrl}>{t('Best Bible Commentaries whole-Bible chart')}</SourceLink>
          </p>
        )}
        {companion && (
          <p className="muted">
            {t('Companion series ·')}{' '}
            <button className="text-btn" onClick={() => choose(companion.id)}>
              {companion.name} ({companion.mark}) <ChevronRight />
            </button>
          </p>
        )}
      </section>
      <div className="sg-assist">
        <div>
          <b>{t('Have a better reference?')}</b>
          <p>
            {rich('Copy a {skill} request and send it with your photo.', {
              skill: <code>$folio-spines</code>,
            })}
          </p>
        </div>
        <CopyRequest name={s.name} existing kind={s.single ? 'book' : 'series'} />
      </div>
    </Modal>
  )
}
function Missing({ entries, words, inspect }) {
  const rows = [...entries].filter(([name]) => words.every((t) => fold(name).includes(t)))
  if (!rows.length)
    return (
      <div className="sg-empty">
        <h3>{entries.size ? t('No matching titles') : t('All commentaries have a design')}</h3>
        <p>
          {entries.size
            ? t('Try another search.')
            : t('You can still refine a design with a photo of your edition.')}
        </p>
      </div>
    )
  return (
    <div className="sg-missing">
      {rows.map(([name, list]) => (
        <section key={name}>
          <div>
            <h3>{name}</h3>
            <button className="text-btn" onClick={() => inspect(list[0])}>
              {count(list.length, 'book')} {'· ' + t('View example')}
              <ChevronRight />
            </button>
          </div>
          <CopyRequest name={name} kind={list[0].series ? 'series' : 'book'} />
        </section>
      ))}
    </div>
  )
}

export function Guide({ library }) {
  const [guideLanguage, setGuideLanguage] = useState(() => languageCode(readPreferences().language))
  const nav = library?.nav
  const hasBooks = !!library?.lib.books.length
  const params = new URLSearchParams(location.search)
  const initialFilter = params.get('filter')
  const [query, setQuery] = useState(nav?.styleSearch || (!library && params.get('q')) || '')
  const [mode, setMode] = useState(!library && Object.hasOwn(filters, initialFilter) ? initialFilter : 'all')
  const [holdings, setHoldings] = useState(nav?.showMissing ? 'missing' : 'all')
  const [opened, setOpened] = useState(nav?.focus || (!library && location.hash.slice(1)) || '')
  const [help, setHelp] = useState(false)
  const [alpha, setAlpha] = useState(!library && params.get('order') === 'az')
  const index = useMemo(() => libraryIndex(library?.lib), [library?.lib])
  useEffect(() => {
    if (library) {
      setOpened(nav.focus)
      if (nav.showMissing) {
        setHoldings('missing')
        setQuery(nav.styleSearch || '')
      }
      return
    }
    const sync = () => setOpened(location.hash.slice(1))
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [nav?.focus, nav?.showMissing, nav?.styleSearch])
  function choose(id) {
    setOpened(id)
    if (library) library.amend({ focus: id })
    else {
      try {
        const address = new URL(location.href)
        address.hash = id
        history.replaceState(null, '', address)
      } catch {
        location.hash = id
      }
    }
  }
  function reset() {
    setQuery('')
    setMode('all')
    setHoldings('all')
  }
  const words = fold(query).split(' ').filter(Boolean)
  const rows = (alpha ? records : sorted).filter(
    (row) =>
      selected(row, mode) &&
      words.every((word) => row.keywords.includes(word)) &&
      (holdings === 'all' || index.owned.has(row.s.id) === (holdings === 'in'))
  )
  const missing = holdings === 'missing'
  return (
    <>
      {!hasBooks && (
        <div className="sg-banner">
          <div>
            <Mark />
            <strong>Folio</strong>
            <span>{t('Reference library')}</span>
            <Version />
            <LanguagePicker compact guideLanguage={guideLanguage} onGuideChange={setGuideLanguage} />
            <AppearanceButton />
          </div>
        </div>
      )}
      <div className={'sg ' + (hasBooks ? 'sg-embedded' : 'sg-standalone')}>
        <div className="sg-head">
          <div>
            {library && (
              <button
                className="text-btn sg-back"
                onClick={() => (library.canGoBack ? library.goBack() : library.navigate('home'))}
              >
                <ChevronLeft />
                {hasBooks ? t('Back to library') : t('Back to import')}
              </button>
            )}
            <h1>{t('Spine guide')}</h1>
            <p>
              {t('{n} series designs', { n: qty(seriesCount) })} <span>·</span>{' '}
              {t('{n} individual works', { n: qty(records.length - seriesCount) })} <span>·</span>{' '}
              {t('{n} reference volumes', { n: qty(volumes) })}
            </p>
          </div>
          <div className="sg-tools">
            <button className="btn light" onClick={() => window.print()}>
              <Printer />
              {t('Print')}
            </button>
            <button className="btn" onClick={() => setHelp(true)}>
              <ImagePlus />
              {t('Add a design')}
            </button>
          </div>
        </div>
        <div className="sg-toolbar">
          <label className="sg-search">
            <Search />
            <input
              type="search"
              aria-label={t('Search spine designs')}
              placeholder={
                missing ? t('Search missing designs…') : t('Find a series, abbreviation, book or colour…')
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button className="icon-btn" aria-label={t('Clear design search')} onClick={() => setQuery('')}>
                <X />
              </button>
            )}
          </label>
          {!missing && (
            <select
              aria-label={t('Filter designs by reference')}
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              {Object.entries(filters).map(([k, label]) => (
                <option key={k} value={k}>
                  {t(label)}
                </option>
              ))}
            </select>
          )}
          {hasBooks && (
            <select
              aria-label={t('Filter designs by library')}
              value={holdings}
              onChange={(e) => setHoldings(e.target.value)}
            >
              <option value="all">{t('Any library')}</option>
              <option value="in">{t('In my library')}</option>
              <option value="outside">{t('Outside my library')}</option>
              <option value="missing">{t('Missing designs ({n})', { n: qty(index.missing.size) })}</option>
            </select>
          )}
          {!missing && (
            <select
              aria-label={t('Sort designs')}
              value={alpha ? 'az' : 'featured'}
              onChange={(e) => setAlpha(e.target.value === 'az')}
            >
              <option value="featured">{t('Featured first')}</option>
              <option value="az">{t('A to Z')}</option>
            </select>
          )}
        </div>
        <div className="sg-meta">
          <span role="status">
            {missing ? t('Commentaries using a fallback design') : count(rows.length, 'design')}
            {hasBooks &&
              ' · ' +
                t('{n} of {total} commentaries matched', { n: qty(index.matched), total: qty(index.total) })}
          </span>
          <span className="sg-meta-help">
            {missing
              ? t('Copy a request and attach a reference photo in Codex')
              : mode === 'chart'
                ? t('{n} chart entries, including companion sets', { n: qty(chartCount) })
                : t('Select a design for colours and sources')}
          </span>
          {(query || mode !== 'all' || holdings !== 'all') && (
            <button onClick={reset} className="text-btn">
              {t('Reset')}
            </button>
          )}
        </div>
        {missing ? (
          <Missing entries={index.missing} words={words} inspect={library.inspect} />
        ) : rows.length ? (
          <div className="sg-grid">
            {rows.map((row) => {
              const link =
                row.s.references.find((r) => r.view === 'spine' && r.url)?.url ||
                row.s.references.find((r) => r.url)?.url
              return (
                <div className="sg-card-wrap" key={row.s.id}>
                  <GuideCard row={row} amount={index.owned.get(row.s.id)?.length} choose={choose} />
                  {link && (
                    <a href={link} className="sg-print-ref" target="_blank" rel="noreferrer">
                      {t('View source')}
                    </a>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="sg-empty">
            <h2>{t('No designs match')}</h2>
            <p>{t('Try a shorter name or add a reference for this series.')}</p>
            <div>
              <button className="text-btn" onClick={reset}>
                {t('Show all designs')}
              </button>
              {query.trim() && <CopyRequest name={query.trim()} />}
            </div>
          </div>
        )}
        <footer className="sg-foot">
          <p>
            {t(
              'A cover study estimates the spine from the jacket. Draft series have fewer than three sample volumes. Editions vary.'
            )}
          </p>
          <p>
            {rich('Explore the {series}, {whole} and {catalogue}.', {
              series: <SourceLink href={chartUrl}>{t('series chart')}</SourceLink>,
              whole: <SourceLink href={wholeUrl}>{t('whole-Bible chart')}</SourceLink>,
              catalogue: <SourceLink href={catalogueUrl}>{t('series catalogue')}</SourceLink>,
            })}
          </p>
        </footer>
      </div>
      {byStyle.has(opened) && (
        <DesignDetails
          key={opened}
          row={byId.get(opened)}
          owned={index.owned.get(opened)}
          close={() => choose('')}
          navigate={library?.navigate}
          inspect={library?.inspect}
          choose={choose}
        />
      )}
      {help && <GuideHelp close={() => setHelp(false)} />}
    </>
  )
}
