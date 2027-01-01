import { t } from './i18n.js'
import { msg } from './languages.js'
import { useMemo, useState, useRef, useEffect } from 'react'
import {
  Check,
  ListFilter,
  ChevronRight,
  Globe2,
  Plus,
  Library,
  Image as ImageIcon,
  MapPin,
  Monitor,
  ArrowUpRight,
} from 'lucide-react'
import { Modal, useLibrary } from './ui.jsx'
import { serverMode } from './storage.js'
import { authorName, related, rooms, topicLabel } from './catalogue.js'
import { centuryShelf, authorShelf, courseShelf, stars } from './discovery.js'
import { Cover, SpineArt, binding, availableStyles, useSpineSource } from './bindings.jsx'
import { sampleCover, useBookCover } from './covers.jsx'
export function links(book) {
  const id = book.id.replace(/^LLS:/i, '').toLowerCase()
  return { desktop: 'logosres:' + id, web: 'https://app.logos.com/books/' + encodeURIComponent(book.id) }
}
export function Links({ book, small = false }) {
  const { workspace, sample } = useLibrary()
  if (sample)
    return small ? null : (
      <p className="sample-note">
        {t('This is an illustrative entry. Import your library to open books in Logos.')}
      </p>
    )
  const urls = links(book)
  const webFirst = workspace.target === 'web'
  const desktop = (
    <a
      href={urls.desktop}
      className={'btn ' + (webFirst ? 'light' : '')}
      title={t('Open in the Logos desktop app')}
    >
      <Monitor />
      {small ? t('Logos') : t('Open in Logos')}
    </a>
  )
  const web = (
    <a
      href={urls.web}
      className={'btn ' + (!webFirst ? 'light' : '')}
      target="_blank"
      rel="noreferrer"
      title={t('Open in the Logos web app')}
    >
      <Globe2 />
      {small ? t('Web') : t('Logos web')}
      <ArrowUpRight />
    </a>
  )
  return (
    <div className="open-buttons">
      {webFirst ? web : desktop}
      {webFirst ? desktop : web}
    </div>
  )
}
function SpineEditor({ book }) {
  const { photos, changeSpine, workspace, modify, navigate } = useLibrary()
  const reference = binding(book).profile
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef()
  const custom = photos.has(book.id)
  async function apply(photo) {
    setBusy(true)
    setError('')
    try {
      await changeSpine(book.id, photo)
    } catch (e) {
      setError(e.message || t('Unable to save this image. Check browser storage.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="spine-editor">
      <summary>
        <ImageIcon />
        {custom ? t('Custom spine photo') : t('Spine artwork')}
        <ChevronRight />
      </summary>
      <p className="muted">
        {custom
          ? serverMode
            ? t('Your image is saved on your Folio server.')
            : t('Your image is saved in this browser for this book.')
          : t(
              'This binding is an approximation. Use a tall photo cropped to the spine to match your own copy.'
            )}
      </p>
      {(reference || book.commentary) && (
        <button
          className="text-btn spine-reference"
          onClick={() =>
            navigate(
              'spines',
              'all',
              reference
                ? { focus: reference.id }
                : { showMissing: true, styleSearch: book.series || book.title }
            )
          }
        >
          {reference ? t('View design and references') : t('Request a series design')} <ChevronRight />
        </button>
      )}
      {book.series && (
        <label className="series-style">
          {t('Design for {series}', { series: book.series })}
          <select
            value={workspace.styles[book.series] || 'auto'}
            onChange={(e) => modify({ styles: { ...workspace.styles, [book.series]: e.target.value } })}
          >
            {Object.entries(availableStyles(book)).map(([k, label]) => (
              <option key={k} value={k}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="controls">
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            const file = e.target.files[0]
            if (file) apply(file)
            e.target.value = ''
          }}
        />
        <button className="btn light" disabled={busy} onClick={() => input.current.click()}>
          {custom ? t('Replace photo') : t('Use spine photo')}
        </button>
        {custom ? (
          <button className="text-btn" disabled={busy} onClick={() => apply(null)}>
            {t('Restore design')}
          </button>
        ) : (
          <small>{t('JPG, PNG or WebP up to 8 MB')}</small>
        )}
      </div>
      {!!error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </details>
  )
}
function DiscoveryLink({ book, dialog }) {
  const { lib, inspect, setDialog } = useLibrary()
  if (dialog.discovery === courseShelf && book.course) {
    const others = lib.books.filter((b) => b.id !== book.id && b.course?.key === book.course.key)
    if (!others.length) return null
    return (
      <div className="course-links">
        <b>{t('Also in this course')}</b>
        {others.map((other) => (
          <button
            className="text-btn"
            key={other.id}
            title={other.title}
            onClick={() => {
              if (dialog.from?.id === other.id) setDialog(dialog.from)
              else inspect(other, null, dialog.from || dialog, courseShelf)
            }}
          >
            {t(other.course.part)}
          </button>
        ))}
      </div>
    )
  }
  const comparison = dialog.discovery === centuryShelf
  const other = lib.byId.get(comparison ? book.companion : book.commentaryId)
  if (!other || (!comparison && dialog.discovery !== authorShelf)) return null
  const label = comparison
    ? t('Also on {book}', { book: t(book.scriptures[0]) })
    : t('Commentary by {author}', { author: authorName(book.authors.find((a) => other.authors.includes(a))) })
  function open() {
    if (dialog.from?.id === other.id) setDialog(dialog.from)
    else inspect(other, null, dialog, comparison ? centuryShelf : undefined)
  }
  return (
    <button className="discovery-link" onClick={open}>
      <span>
        <small>{[label, other.year].filter(Boolean).join(' · ')}</small>
        <strong>{other.title}</strong>
      </span>
      <ChevronRight />
    </button>
  )
}

const spineLabels = {
  book: msg('Using the built-in spine for this book'),
  series: msg('Using the built-in series spine'),
  custom: msg('Your series design'),
  photo: msg('Your spine photo'),
}

function CoverFile({ id, saved, change, image }) {
  const input = useRef()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function apply(file) {
    setBusy(true)
    setError('')
    try {
      await change(id, file)
    } catch (e) {
      setError(e.name === 'Error' ? e.message : t('Unable to save this image. Check browser storage.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="cover-file">
      <summary>{saved ? t('Saved cover') : t('Keep a cover')}</summary>
      {image && !saved && (
        <p>{t('To keep the cover shown above, right-click it and save the image first.')}</p>
      )}
      <p>
        {t('Choose a front cover from your computer. This browser keeps a small copy. Backups exclude it.')}
      </p>
      <input
        type="file"
        hidden
        ref={input}
        aria-label={t('Choose cover file')}
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.target.files[0]
          if (file) apply(file)
          event.target.value = ''
        }}
      />
      <button className="text-btn" disabled={busy} onClick={() => input.current.click()}>
        {t('Choose cover file')}
      </button>
      {saved && (
        <button className="text-btn" disabled={busy} onClick={() => apply(null)}>
          {t('Remove saved cover')}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  )
}

function coverCaption(image, source, strip, file) {
  if (image === undefined) return t('Looking up cover…')
  const spine =
    t(spineLabels[source]) ||
    (strip?.digest ? t('Saved local spine') : strip ? t('Estimated spine') : t('Illustrated spine'))
  const cover = file ? t('Saved cover') : t('Logos cover')
  return (image ? cover : t('Cover unavailable')) + ' · ' + spine
}

function BookPreview({ book, children }) {
  const { workspace, sample, coverSession } = useLibrary()
  const { source, strip } = useSpineSource(book)
  const { lookup, update, changeFile } = coverSession
  const file = coverSession.files.get(book.id)?.file
  const { available, requested, image, request } = useBookCover(
    sample ? '' : book.id,
    lookup,
    workspace.covers,
    file
  )
  // Keep dragging local to the preview. Only Apply changes the shelf.
  const [draft, setDraft] = useState(null)
  const adjustButton = useRef()
  const saved = coverSession.saved.get(book.id)
  const automatic = () => saved || sampleCover(image)
  const estimate = !source && workspace.coverSpines && !coverSession.hasChoice(book.id)
  useEffect(() => {
    if (image && estimate) update(book.id, sampleCover(image), false)
  }, [book.id, image, estimate, update])
  useEffect(() => {
    if (!strip) setDraft(null)
  }, [strip])
  const adjusting = draft && strip && image
  function finishAdjustment(apply) {
    if (apply && draft.position !== strip.position) update(book.id, draft)
    setDraft(null)
    requestAnimationFrame(() => adjustButton.current?.focus({ preventScroll: true }))
  }
  return (
    <>
      <div className="detail-head">
        <div className="preview">
          <div className="mini-spine" style={{ width: binding(book).w * 0.73 }}>
            <SpineArt book={book} preview={draft} />
          </div>
          <Cover book={book} image={image}>
            {adjusting && (
              <input
                className="cover-sampler"
                data-automatic={draft.position === null || undefined}
                type="range"
                min="0"
                max="100"
                autoFocus
                aria-label={t('Spine colour position')}
                aria-valuetext={
                  draft.position === null
                    ? t('Automatic colours')
                    : t('{n}% from the left', { n: draft.position })
                }
                value={draft.position ?? 6}
                onChange={(e) => setDraft(sampleCover(image, e.target.valueAsNumber))}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== 'Escape') return
                  e.preventDefault()
                  finishAdjustment(e.key === 'Enter')
                }}
              />
            )}
          </Cover>
        </div>
        {children}
      </div>
      {(available || changeFile || (saved && !source)) && (
        <div className="cover-status">
          {adjusting ? (
            <>
              <span>
                {draft.position === null && t('Auto') + ' · '}
                {t('Drag on the cover or use ← →')}
              </span>
              <button
                className="text-btn"
                title={t('Return to automatic cover colours')}
                onClick={() => setDraft(automatic())}
              >
                {t('Reset')}
              </button>
              <button className="text-btn" onClick={() => finishAdjustment(false)}>
                {t('Cancel')}
              </button>
              <button className="text-btn" onClick={() => finishAdjustment(true)}>
                {t('Apply colours')}
              </button>
            </>
          ) : (
            <>
              {!requested ? (
                <>
                  {strip?.colours && <span role="status">{t('Saved local spine')}</span>}
                  {available && (
                    <button
                      className="text-btn cover-request"
                      onClick={request}
                      title={t('Send this resource ID to the Logos cover service')}
                    >
                      <ImageIcon />
                      {t('Look up cover on Logos')}
                    </button>
                  )}
                </>
              ) : (
                <span role="status">{coverCaption(image, source, strip, file)}</span>
              )}
              {strip && image && (
                <button
                  className="text-btn"
                  ref={adjustButton}
                  onClick={() => setDraft(strip)}
                  title={t('Choose a different part of this cover for this session')}
                >
                  {t('Adjust colours')}
                </button>
              )}
              {!source && (strip || image || saved) && (
                <button
                  className="text-btn"
                  title={
                    strip
                      ? t('Hide cover colours for this session')
                      : saved
                        ? t('Show the local spine again')
                        : t('Use colours from this cover for this session')
                  }
                  onClick={() => update(book.id, strip ? null : automatic())}
                >
                  {strip
                    ? t('Restore illustrated spine')
                    : saved
                      ? t('Use saved spine')
                      : t('Use cover colours')}
                </button>
              )}
              {changeFile && <CoverFile id={book.id} saved={!!file} change={changeFile} image={image} />}
            </>
          )}
        </div>
      )}
    </>
  )
}

export function BookDetails({ dialog, close }) {
  const { lib, workspace, put, navigate, create, inspect, notify, setDialog, sample } = useLibrary()
  const book = lib.byId.get(dialog.id)
  const similar = useMemo(() => related(book, lib.books), [book, lib])
  const onDesk = workspace.desk.includes(book.id)
  const memberships = workspace.projects.filter((p) => !p.rule || p.ids.includes(book.id))
  const jumps = (values, group, display = (v) => v) =>
    values.map((value) => (
      <button key={value} onClick={() => navigate('all', group, { focus: value })}>
        {display(value)}
      </button>
    ))
  return (
    <Modal
      close={close}
      panel="drawer details"
      label={book.title}
      onBack={dialog.from ? () => setDialog(dialog.from) : undefined}
    >
      <BookPreview book={book}>
        <div>
          <span className="eyebrow">{book.type === 'Other' ? t('Other') : book.type}</span>
          <h2>{book.title}</h2>
          <p className="authors">
            {book.authors.map((a, i) => (
              <span key={a}>
                {i > 0 ? ' · ' : ''}
                <button onClick={() => navigate('all', 'authors', { focus: a })}>{authorName(a)}</button>
              </span>
            ))}
          </p>
          <p className="muted">{[book.publishers.join(' / '), book.year].filter(Boolean).join(' · ')}</p>
        </div>
      </BookPreview>
      <Links book={book} />
      <div className="detail-actions">
        <button
          className={'btn light ' + (onDesk ? 'applied' : '')}
          onClick={() => put('desk', book.id, !onDesk)}
        >
          {onDesk ? <Check /> : <Library />}
          {onDesk ? t('Remove from Working Shelf') : t('Add to Working Shelf')}
        </button>
        <button className="btn light" onClick={() => navigate('all', 'all', { locate: book.id })}>
          <MapPin />
          {t('Show in library')}
        </button>
      </div>
      {dialog.discovery && <DiscoveryLink book={book} dialog={dialog} />}
      <section>
        <div className="pair">
          <h3>{t('Study Shelves')}</h3>
          <button className="text-btn" onClick={() => create([book.id], dialog)}>
            <Plus />
            {t('New Study Shelf')}
          </button>
        </div>
        {memberships.length > 0 ? (
          <div className="memberships">
            {memberships.map((p) => {
              if (p.rule)
                return (
                  <button
                    className="room-check"
                    key={p.id}
                    onClick={() => navigate(p.id)}
                    title={t('Open Smart Shelf')}
                  >
                    <ListFilter style={{ color: p.color }} /> {p.name} <ChevronRight />
                  </button>
                )
              const added = p.ids.includes(book.id)
              return (
                <button
                  className="room-check"
                  key={p.id}
                  onClick={() => put(p.id, book.id, !added)}
                  aria-pressed={added}
                >
                  <i style={{ background: p.color }} />
                  {p.name}
                  {added ? <Check /> : <Plus />}
                </button>
              )
            })}
          </div>
        ) : (
          <p className="muted">{t('Start a Study Shelf with this book and add others as you go.')}</p>
        )}
      </section>
      {!sample && <SpineEditor book={book} />}
      {book.description && (
        <section>
          <p>{book.description}</p>
        </section>
      )}
      <section className="metadata">
        {book.series && (
          <div>
            <b>{t('Series')}</b>
            <span>{jumps([book.series], 'series')}</span>
          </div>
        )}
        {book.scriptures.length > 0 && (
          <div>
            <b>{t('Bible books')}</b>
            <span>{jumps(book.scriptures, 'scriptures', t)}</span>
          </div>
        )}
        {book.subjects.length > 0 && (
          <div>
            <b>{t('Topics')}</b>
            <span>{jumps(book.subjects, 'subjects', topicLabel)}</span>
          </div>
        )}
        {book.themes.length > 0 && (
          <div>
            <b>{t('Themes')}</b>
            <span>{jumps(book.themes, 'themes', t)}</span>
          </div>
        )}
        {book.rooms.length > 0 && (
          <div>
            <b>{t('Sections')}</b>
            <span>
              {book.rooms.map((id) => (
                <button key={id} onClick={() => navigate(id)}>
                  {t(rooms.find((r) => r.id === id).name)}
                </button>
              ))}
            </span>
          </div>
        )}
        {book.tags.length > 0 && (
          <div>
            <b>{t('My tags')}</b>
            <span>{jumps(book.tags, 'tags')}</span>
          </div>
        )}
        {book.languages.length > 0 && (
          <div>
            <b>{t('Language')}</b>
            <span>{book.languages.join(', ')}</span>
          </div>
        )}
        {book.license && (
          <div>
            <b>{t('Licence')}</b>
            <span>{book.license}</span>
          </div>
        )}
        {stars(book.rating) > 0 && (
          <div>
            <b>{t('My rating')}</b>
            <span>{book.rating} / 5</span>
          </div>
        )}
        {stars(book.communityRating) > 0 && (
          <div>
            <b>{t('Community')}</b>
            <span>{book.communityRating} / 5</span>
          </div>
        )}
        {book.edition && (
          <div>
            <b>{t('Edition')}</b>
            <span>{book.edition}</span>
          </div>
        )}
        {book.electronicYear && (
          <div>
            <b>{t('Digital edition')}</b>
            <span>{book.electronicYear}</span>
          </div>
        )}
        {book.lastUpdated && (
          <div>
            <b>{t('Last updated')}</b>
            <span>{book.lastUpdated.split('T')[0]}</span>
          </div>
        )}
        <div>
          <b>{t('Resource ID')}</b>
          <span>{book.id}</span>
        </div>
      </section>
      {!!similar.length && (
        <section>
          <h3>{t('Related books')}</h3>
          <div className="suggestions">
            {similar.map(({ b, why }) => (
              <button key={b.id} onClick={() => inspect(b, null, dialog)}>
                <Cover book={b} />
                <span>
                  <strong>{b.title}</strong>
                  <small>{why}</small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
        </section>
      )}
    </Modal>
  )
}
