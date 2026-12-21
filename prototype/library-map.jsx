import { useMemo } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight } from 'lucide-react'
import { qty, scripture } from './catalogue.js'
import { coverage } from './library.js'
import { useLibrary } from './ui.jsx'

// Use the range in this library. Even a collection with every book covered
// should show which shelves are fuller. Zero always has a separate pattern.
function scale(counts) {
  const values = [...counts.values()].filter(Boolean)
  const bands = []
  if (values.length < counts.size) bands.push({ low: 0, high: 0, tone: 0 })
  if (!values.length) return bands
  const min = Math.min(...values)
  const max = Math.max(...values)
  const steps = Math.min(4, max - min + 1)
  for (let i = 0; i < steps; i++) {
    const low = min + Math.floor((i * (max - min + 1)) / steps)
    const high = min + Math.floor(((i + 1) * (max - min + 1)) / steps) - 1
    if (values.some((v) => v >= low && v <= high)) {
      const tone = steps === 1 ? 3 : 1 + Math.round((3 * i) / (steps - 1))
      bands.push({ low, high, tone })
    }
  }
  return bands
}
const volumes = (n) => qty(n) + (n === 1 ? ' commentary' : ' commentaries')

export function LibraryMap() {
  const { lib, navigate, canGoBack, goBack } = useLibrary()
  const { counts, mapped, unassigned } = useMemo(() => coverage(lib.books), [lib])
  const bands = scale(counts)
  const covered = (books) => books.filter((s) => counts.get(s) > 0).length
  return (
    <div className="library-map">
      <div className="crumbs">
        {canGoBack && (
          <button className="previous" onClick={goBack}>
            <ArrowLeft /> Back
          </button>
        )}
        <button onClick={() => navigate('home')}>My library</button>
        <ChevronRight />
        <span>Library map</span>
      </div>
      <div className="heading">
        <div className="title-block">
          <h1>Library map</h1>
          <p>
            {volumes(mapped)} covering {covered(scripture)} of {scripture.length} Bible books
          </p>
        </div>
        <div className="map-legend" aria-label="Number of commentaries per Bible book">
          {bands.map(({ low, high, tone }) => (
            <span key={tone}>
              <i data-tone={tone} />
              {low === high ? qty(low) : qty(low) + '–' + qty(high)}
            </span>
          ))}
        </div>
      </div>
      <p className="map-hint">
        {mapped
          ? 'Choose a Bible book to browse its commentaries.' +
            (bands.filter((b) => b.tone).length > 1 ? ' Darker tiles show fuller shelves.' : '')
          : 'No commentaries in this library could be matched to individual Bible books.'}
      </p>
      {[scripture.slice(0, 39), scripture.slice(39)].map((books, i) => (
        <section key={i} aria-labelledby={'testament-' + i}>
          <div className="section-title">
            <h2 id={'testament-' + i}>{i ? 'New Testament' : 'Old Testament'}</h2>
            <div className="hairline" />
            <span>
              {covered(books)} of {books.length} covered
            </span>
          </div>
          <div className="map-grid">
            {books.map((name) => {
              const n = counts.get(name)
              const label = name + ' · ' + volumes(n)
              return (
                <button
                  key={name}
                  data-tone={bands.find((band) => n >= band.low && n <= band.high).tone}
                  aria-label={label}
                  title={label}
                  disabled={!n}
                  onClick={() => navigate('commentaries', 'scriptures', { focus: name })}
                >
                  <span className={name.length >= 13 ? 'long-label' : undefined}>{name}</span>
                  <strong>{qty(n)}</strong>
                  {!!n && <ArrowRight />}
                </button>
              )
            })}
          </div>
        </section>
      ))}
      <p className="map-foot">
        Folio matches titles and Logos subjects. A commentary covering several books counts once on each tile.
        {!!unassigned && ' ' + volumes(unassigned) + ' could not be matched to a specific book.'}
        {!!lib.roomBooks.commentaries.length && (
          <button className="text-btn" onClick={() => navigate('commentaries')}>
            All commentaries <ArrowRight />
          </button>
        )}
      </p>
    </div>
  )
}
