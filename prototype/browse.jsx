import { t, qty, count, inlineLabel } from './i18n.js'
import { useState, useRef, useMemo, useLayoutEffect } from 'react'
import {
  Shuffle,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  BookPlus,
  PenLine,
  LocateFixed,
  BookMarked,
  Minus,
  Library,
  ListFilter,
} from 'lucide-react'
import {
  rooms,
  groupNames,
  filterNames,
  groupBooks,
  alphabetical,
  matchBooks,
  scripture,
  listValues,
  groupValues,
  furtherReading,
  discover,
  discoveryInfo,
  deskShelf,
} from './catalogue.js'
import { PageNav, useLibrary, Picker, display, Empty, views } from './ui.jsx'
import { Rack, useWidth, fit, splitRows } from './shelves.jsx'
import { Links } from './details.jsx'
import { Cover } from './bindings.jsx'
import { ruleFromView } from './smart.js'
import { describeRule } from './smart-editor.jsx'
import { SelectionCheck } from './selection.jsx'

function facets(books, key) {
  const counts = new Map()
  for (const b of books)
    for (const value of listValues(b, key)) counts.set(value, 1 + (counts.get(value) || 0))
  return [...counts].sort(([a], [b]) => alphabetical(display(key, a), display(key, b)))
}
function Narrow({ books, filters, change, discovery }) {
  const options = useMemo(
    () =>
      Object.keys(filterNames)
        .filter((key) => key !== 'discovery' || !discovery || filters.discovery)
        .map((k) => {
          const possible = matchBooks(books, '', { ...filters, [k]: '' })
          const values = facets(possible, k)
          if (filters[k] && !values.some(([v]) => v === filters[k])) values.unshift([filters[k], 0])
          return [k, values]
        })
        .filter(([k, values]) => values.length > 0),
    [books, filters, discovery]
  )
  return (
    <div className="filters">
      {options.map(([key, values]) => (
        <Picker
          key={key}
          facet={key}
          label={t(filterNames[key])}
          options={values}
          current={filters[key]}
          pick={(v) => change(key, v)}
        />
      ))}
      {Object.values(filters).some(Boolean) && (
        <button className="text-btn" onClick={() => change()}>
          {t('Clear filters')}
        </button>
      )}
    </div>
  )
}

function WiderShelf({ name, books, selected, zoom, space }) {
  const { navigate } = useLibrary()
  const { theme, picks } = useMemo(() => furtherReading(name, books, selected), [name, books, selected])
  if (!picks.length) return null
  return (
    <section className="wider">
      <div className="section-title">
        <h2>{t('Wider reading')}</h2>
        <div className="hairline" />
        {theme && (
          <button className="text-btn" onClick={() => navigate('all', 'themes', { focus: theme })}>
            {t('Explore theme')} <ArrowRight />
          </button>
        )}
      </div>
      <p>
        {theme
          ? t('Other books in the theme “{theme}”.', { theme: t(theme) })
          : t('More by authors on your {book} shelves.', { book: t(name) })}{' '}
        {t('These are suggestions beyond the results for {book}.', { book: t(name) })}
      </p>
      <Rack items={fit(picks, space, zoom)} zoom={zoom} tag={t(theme) || t('Related authors')} />
    </section>
  )
}

function GroupRow({ group, books, label, show, space, zoom, mark }) {
  const discovery = group === 'discovery' ? label : undefined
  const first = fit(books, space, zoom, discovery)
  const hasMore = first.length < books.length
  return (
    <section className="group">
      <div className="group-heading">
        <button className="section-link" onClick={show}>
          <h2>{display(group, label)}</h2>
          <span>{qty(books.length)}</span>
        </button>
        <div className="hairline" />
        <button className="text-btn" onClick={show}>
          {hasMore ? t('View all {n}', { n: qty(books.length) }) : t('View shelf')} <ArrowRight />
        </button>
      </div>
      {discovery && <p className="explainer">{t(discoveryInfo[label])}</p>}
      <Rack items={first} zoom={zoom} mark={mark} discovery={discovery} />
    </section>
  )
}
function BiblePicker({ groups, current, choose }) {
  const options = new Set(groups.map((g) => g.label))
  return (
    <details className="biblical" open={!current} key={current}>
      <summary>
        {current ? t('Choose another Bible book') : t('Choose a biblical book')}
        <ChevronRight />
      </summary>
      <div className="canon">
        {[t('Old Testament'), t('New Testament')].map((section, i) => (
          <div key={section}>
            <h3>{section}</h3>
            <div>
              {(i === 0 ? scripture.slice(0, 39) : scripture.slice(39)).map((name) => (
                <button
                  key={name}
                  disabled={!options.has(name)}
                  aria-pressed={current === name}
                  onClick={() => choose(current === name ? '' : name)}
                >
                  {t(name)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </details>
  )
}
function groupedCount(groups) {
  return new Set(groups.flatMap((g) => g.books.map((b) => b.id))).size
}
const PER_PAGE = 5
export function Browse() {
  const {
    lib,
    nav,
    navigate,
    amend,
    workspace,
    editProject,
    setDialog,
    create,
    inspect,
    picks,
    put,
    modify,
    clearQuery,
    goBack,
    canGoBack,
  } = useLibrary()
  const { place, group, focus, filters, page, q, locate, context } = nav
  const searching = place === 'search'
  const desk = place === 'desk'
  const project = workspace.projects.find((p) => p.id === place)
  const room = rooms.find((r) => r.id === place)
  const ids = project?.ids || (desk ? workspace.desk : null)
  const base = useMemo(
    () =>
      ids ? ids.map((id) => lib.byId.get(id)).filter(Boolean) : room ? lib.roomBooks[room.id] : lib.books,
    [ids, room, lib]
  )
  const filtersUsed = Object.entries(filters).filter(([, v]) => v)
  const [expanded, setExpanded] = useState(false)
  const reorder = nav.shuffle || 0
  const discovery = group === 'discovery'
  const deskBooks = useMemo(
    () => workspace.desk.map((id) => lib.byId.get(id)).filter(Boolean),
    [workspace.desk, lib]
  )
  const filtered = useMemo(() => matchBooks(base, q, filters), [base, q, filters])
  const highlight = context && (searching || filtersUsed.length > 0) && filtered.length > 0
  const matches = useMemo(
    () => new Set(highlight ? filtered.map((b) => b.id) : locate ? [locate] : []),
    [highlight, filtered, locate]
  )
  const groups = useMemo(
    () =>
      discovery ? discover(filtered, deskBooks, reorder) : groupBooks(highlight ? base : filtered, group),
    [highlight, base, filtered, group, deskBooks, reorder]
  )
  const selected =
    group !== 'all' && focus ? groups.find((g) => g.label === focus) || { label: focus, books: [] } : null
  const scoped = selected ? selected.books : groups[0]?.books || []
  const available = useMemo(() => {
    if (focus === deskShelf && discovery)
      return discover(base, deskBooks).find((g) => g.label === deskShelf)?.books || []
    if (!focus || group === 'all') return base
    return base.filter((b) => groupValues(b, group).includes(focus))
  }, [base, group, focus, deskBooks, discovery])
  const represented = useMemo(() => groupedCount(groups), [groups])
  const selection = useMemo(() => {
    if (selected) return scoped
    if (!discovery) return filtered
    return [...new Set(groups.flatMap((g) => g.books))]
  }, [selected, scoped, discovery, filtered, groups])
  const canGather =
    !picks.active &&
    !project &&
    !desk &&
    selection.length > 0 &&
    (selected || searching || !!filtersUsed.length)
  const rule = ruleFromView(nav)
  function saveRule() {
    const title = focus
      ? display(group, focus)
      : q.trim() || (filtersUsed.length ? display(...filtersUsed[0]) : t(room?.name))
    setDialog({ type: 'room', rule, name: (title || '').slice(0, 64) })
  }
  const grouped = group !== 'all' && !selected
  const widthRef = useRef()
  const width = useWidth(widthRef)
  const zoom = workspace.zoom
  const space = Math.max(200, width - 42)
  const discoveryName = discovery ? focus : undefined
  const rows = useMemo(
    () => (grouped ? [] : splitRows(scoped, space, zoom, discoveryName)),
    [scoped, space, grouped, zoom, discoveryName]
  )
  const visible = useMemo(() => {
    const list = grouped ? groups : rows
    if (!highlight) return list.map((row, i) => ({ row, i }))
    return list
      .map((row, i) => ({ row, i }))
      .filter(({ row }) => (grouped ? row.books : row).some((b) => matches.has(b.id)))
  }, [grouped, groups, rows, matches, highlight])
  const pages = Math.ceil(visible.length / PER_PAGE)
  const locateIndex = locate
    ? visible.findIndex(({ row }) => !grouped && row.some((b) => b.id === locate))
    : -1
  const current =
    locateIndex >= 0 ? Math.floor(locateIndex / PER_PAGE) : Math.min(Math.max(0, pages - 1), page)
  const shown = visible.slice(current * PER_PAGE, (current + 1) * PER_PAGE)
  const name =
    t(room?.name) ||
    project?.name ||
    (searching ? t('Search results') : desk ? t('Working Shelf') : t(groupNames[group]))
  const reset = (props) => amend({ page: 0, locate: '', context: false, ...props })
  function changeFilter(key, value) {
    reset({ filters: key ? { ...filters, [key]: value } : {} })
  }
  function show(label) {
    if (searching) reset({ focus: label })
    else navigate(place, group, { focus: label, q, filters, shuffle: reorder })
  }
  const paging = (
    <PageNav page={current} total={pages} move={(next) => amend({ page: next, locate: '' }, true)} />
  )
  useLayoutEffect(() => {
    if (locate && width && locateIndex >= 0) {
      const el = widthRef.current.querySelector('.found')
      el?.scrollIntoView({ block: 'center' })
      el?.focus({ preventScroll: true })
    }
  }, [locate, locateIndex, width])
  const HeadingIcon = views[group]
  const scopeLabel = selected ? display(group, focus) : name
  return (
    <div className="browse" ref={widthRef}>
      <div className="crumbs">
        {canGoBack && !locate && (
          <button className="previous" onClick={goBack}>
            <ArrowLeft /> {t('Back')}
          </button>
        )}
        <button onClick={() => navigate('home')}>{t('My library')}</button>
        <ChevronRight />
        {selected && (
          <>
            <button onClick={() => reset({ focus: '' })}>{name}</button>
            <ChevronRight />
          </>
        )}
        <span>{scopeLabel}</span>
      </div>
      <div className="heading">
        <div className="title-block">
          <h1>
            {desk && <Library />}
            {project?.rule && <ListFilter />}
            {scopeLabel}
          </h1>
          <p className={discovery && selected ? 'discovery-summary' : undefined}>
            {searching || filtersUsed.length || (grouped && represented !== base.length)
              ? t('{n} of {total}', {
                  n: qty(!selected && group !== 'all' ? represented : selection.length),
                  total: count(available.length, 'resource'),
                })
              : count(selected ? scoped.length : base.length, 'resource')}
            {grouped && (
              <>
                <i />
                {discovery ? count(groups.length, 'shelf') : count(groups.length, 'group')}
              </>
            )}
            {discovery && (
              <>
                <i />
                {selected ? t(discoveryInfo[focus]) : t('A new mix each day')}
              </>
            )}
            {project?.rule && (
              <>
                <i />
                {t('Smart Shelf') + ' ·'} {describeRule(project.rule)}
              </>
            )}
            {project?.desc && (
              <>
                <i />
                {project.desc}
              </>
            )}
            {selected && group === 'themes' && (
              <>
                <i />
                {t('Based on titles, subjects, series and tags')}
              </>
            )}
            {selected && group === 'scriptures' && (
              <>
                <i />
                {t('From biblical subjects and titles')}
              </>
            )}
            {desk && base.length > 0 && (
              <>
                <i />
                {t('Kept here until you remove them')}
              </>
            )}
          </p>
        </div>
        {project && (
          <div className="controls">
            <button className="btn light" onClick={() => editProject(project)}>
              <PenLine />
              {project.rule ? t('Edit Smart Shelf') : t('Edit shelf')}
            </button>
            {!project.rule && (
              <button className="btn" onClick={() => setDialog({ type: 'add', id: place })}>
                <Plus />
                {t('Add books')}
              </button>
            )}
          </div>
        )}
        {desk && base.length > 0 && !picks.active && (
          <div className="controls">
            <button className="btn light" onClick={() => setDialog({ type: 'clear' })}>
              {t('Clear shelf')}
            </button>
            <button className="btn" onClick={() => create(workspace.desk)}>
              <BookPlus />
              {t('Save as Study Shelf')}
            </button>
          </div>
        )}
        {(canGather || rule) && (
          <div className="controls shelf-controls">
            {rule && (
              <button
                className="btn light"
                title={t('Save the current search and filters as a shelf that updates automatically')}
                onClick={saveRule}
              >
                <ListFilter />
                {t('Save Smart Shelf')}
              </button>
            )}
            {canGather && (
              <button
                className="btn"
                onClick={() =>
                  setDialog({
                    type: 'collect',
                    ids: selection.map((b) => b.id),
                    name: focus ? display(group, focus) : q.trim(),
                  })
                }
              >
                <BookPlus />
                {t('Add {n} to Study Shelf', { n: qty(selection.length) })}
              </button>
            )}
          </div>
        )}
        {searching && (
          <button className="btn light" onClick={clearQuery}>
            <X />
            {t('Close search')}
          </button>
        )}
        {locate && (
          <button className="btn light" onClick={goBack}>
            <ArrowLeft />
            {t('Back to browsing')}
          </button>
        )}
      </div>
      {!!base.length && (
        <>
          <div className="toolbar">
            <label className="select-label">
              <HeadingIcon />
              <select
                aria-label={t('View by')}
                value={group}
                onChange={(e) => reset({ group: e.target.value, focus: '' })}
              >
                {Object.entries(groupNames).map(([key, title]) => (
                  <option key={key} value={key}>
                    {t(title)}
                  </option>
                ))}
              </select>
              <ChevronRight />
            </label>
            {group !== 'all' && group !== 'scriptures' && (
              <Picker
                facet={group}
                current={selected?.label}
                options={groups.map((g) => [g.label, g.books.length])}
                label={
                  discovery
                    ? t('All discoveries')
                    : t('All {group}', { group: inlineLabel(t(groupNames[group])) })
                }
                pick={(label) => (discovery && label && !selected ? show(label) : reset({ focus: label }))}
              />
            )}
            <button
              className={'btn light ' + (expanded || filtersUsed.length ? 'applied' : '')}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <SlidersHorizontal />
              {t('Filters')}
              {filtersUsed.length ? ' (' + filtersUsed.length + ')' : ''}
            </button>
            {discovery && (
              <button
                className="btn light"
                title={selected ? t('Shuffle books on this shelf') : t('Shuffle the shelves and their books')}
                onClick={() => reset({ shuffle: reorder + 1 })}
              >
                <Shuffle />
                {t('Shuffle')}
              </button>
            )}
            {(searching || !!filtersUsed.length) && group === 'all' && !!filtered.length && (
              <button
                className={'btn light ' + (highlight ? 'applied' : '')}
                aria-pressed={highlight}
                onClick={() => reset({ context: !highlight })}
              >
                <LocateFixed />
                {highlight ? t('Gather matches') : t('On original shelves')}
              </button>
            )}
            <span className="spacer" />
            <div className="sizes" aria-label={t('Spine size')}>
              <button
                className="icon-btn"
                aria-label={t('Smaller spines')}
                disabled={zoom <= 0.7}
                onClick={() => modify({ zoom: Math.max(0.7, +(zoom - 0.1).toFixed(1)) })}
              >
                <Minus />
              </button>
              <button className="percent" onClick={() => modify({ zoom: 1 })} title={t('Reset spine size')}>
                {Math.round(zoom * 100)}%
              </button>
              <button
                className="icon-btn"
                aria-label={t('Larger spines')}
                disabled={zoom >= 1.4}
                onClick={() => modify({ zoom: Math.min(1.4, +(zoom + 0.1).toFixed(1)) })}
              >
                <Plus />
              </button>
            </div>
            {paging}
          </div>
          {expanded && (
            <Narrow books={available} filters={filters} change={changeFilter} discovery={discovery} />
          )}
          {!expanded && !!filtersUsed.length && (
            <div className="chips">
              {filtersUsed.map(([key, value]) => (
                <button key={key} onClick={() => changeFilter(key, '')}>
                  {display(key, value)} <X />
                </button>
              ))}
              <button onClick={() => reset({ filters: {} })}>{t('Clear all')}</button>
            </div>
          )}
          {group === 'scriptures' && (!!groups.length || !!selected) && (
            <BiblePicker
              groups={groups}
              current={selected?.label || ''}
              choose={(v) => (v ? show(v) : reset({ focus: '' }))}
            />
          )}
        </>
      )}
      {ids && base.length < ids.length && (
        <p className="note">
          {t('{total} unavailable in this export. They’ll reappear here if restored.', {
            total: count(ids.length - base.length, 'saved resource'),
          })}
        </p>
      )}
      {!visible.length ? (
        <Empty
          icon={project ? BookMarked : desk ? Library : Search}
          title={
            project && !base.length
              ? project.rule
                ? t('No matches yet')
                : t('Your Study Shelf is ready')
              : desk && !base.length
                ? t('Your Working Shelf is empty')
                : !base.length
                  ? t('No books in this section')
                  : !filtered.length || selected
                    ? t('No matching books')
                    : t('No books grouped here')
          }
          action={
            project?.rule && !base.length ? (
              <button className="btn light" onClick={() => editProject(project)}>
                <ListFilter /> {t('Change filters')}
              </button>
            ) : project && !base.length ? (
              <button className="btn" onClick={() => setDialog({ type: 'add', id: place })}>
                <Plus />
                {t('Choose books')}
              </button>
            ) : filtersUsed.length ? (
              <button className="btn light" onClick={() => changeFilter()}>
                {t('Clear filters')}
              </button>
            ) : selected ? (
              <button className="btn light" onClick={() => reset({ focus: '' })}>
                {t('Back to {name}', { name })}
              </button>
            ) : (
              <button className="btn light" onClick={() => navigate('all')}>
                {t('Browse all books')} <ArrowRight />
              </button>
            )
          }
        >
          {desk && !base.length ? (
            t(
              'Drag a spine onto Working Shelf to set it aside. Save the books as a Study Shelf whenever you like.'
            )
          ) : project && !base.length ? (
            project.rule ? (
              t('Matching books will appear automatically the next time you import your library.')
            ) : (
              t('Choose books from your library, or drag a spine onto this shelf in the sidebar.')
            )
          ) : place === 'commentaries' && !base.length ? (
            <>
              {t('In All books, open a commentary and check the book type above its title.')}
              <br />
              {t('If it says “Other”, try importing your full Logos XML again.')}
            </>
          ) : !filtered.length ? (
            t('Try fewer filters or a shorter search.')
          ) : (
            t('Choose another view to see books with different metadata.')
          )}
        </Empty>
      ) : (
        <div className={'shelves ' + (grouped ? 'grouped' : '')}>
          {shown.map(({ row, i }) =>
            grouped ? (
              <GroupRow
                key={row.label}
                {...row}
                group={group}
                space={space}
                zoom={zoom}
                show={() => show(row.label)}
                mark={matches}
              />
            ) : (
              <Rack
                key={i}
                items={row}
                discovery={discoveryName}
                zoom={zoom}
                mark={matches}
                tag={t(desk || project ? 'Row {n}' : 'Shelf {n}', { n: String(i + 1).padStart(2, '0') })}
              />
            )
          )}
        </div>
      )}
      {pages > 1 && <div className="foot-pages">{paging}</div>}
      {group === 'scriptures' && selected && !!scoped.length && current === 0 && !project && !desk && (
        <WiderShelf name={focus} books={filtered} selected={scoped} space={space} zoom={zoom} />
      )}
      {(desk || project) && !grouped && !!scoped.length && (
        <section className="reading-list">
          <div className="section-title">
            <h2>{t('On this shelf')}</h2>
            <div className="hairline" />
          </div>
          {shown
            .flatMap(({ row }) => row)
            .filter((b) => !highlight || matches.has(b.id))
            .map((b) => (
              <div key={b.id} className="desk-item">
                <button className="desk-book" {...picks.props(b.id)} onClick={(e) => inspect(b, e)}>
                  <Cover book={b} />
                  <span>
                    <strong>{b.title}</strong>
                    <small>{b.authors.join(' · ') || b.type}</small>
                  </span>
                  <SelectionCheck id={b.id} />
                </button>
                <Links book={b} small />
                {!project?.rule && !picks.active && (
                  <button
                    className="icon-btn"
                    aria-label={t('Remove {item}', { item: b.title })}
                    title={t('Remove')}
                    onClick={() => put(place, b.id, false)}
                  >
                    <X />
                  </button>
                )}
              </div>
            ))}
        </section>
      )}
    </div>
  )
}
