import {
  createContext,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { sampleCover, stripHeight } from './cover-sampler.js'
import { cachedCovers, clearCoverCache, coverKey, enableCoverCache } from './cover-cache.js'

// Only the details panel asks for covers. Keep a small set of recent responses,
// including misses, so returning from a related book needs no second request.
function loadImage(url) {
  return new Promise((resolve) => {
    const image = new Image()
    image.alt = ''
    image.referrerPolicy = 'no-referrer'
    const timeout = setTimeout(() => {
      complete(null)
      image.removeAttribute('src')
    }, 12000)
    function complete(value) {
      clearTimeout(timeout)
      image.onload = image.onerror = null
      resolve(value)
    }
    image.onerror = () => complete(null)
    image.onload = () => complete(image.naturalWidth > 10 && image.naturalHeight > 10 ? image : null)
    image.src = url
  })
}

function coverLookup(remember) {
  const recent = new Map()
  let pending = null
  let nextStart = 0
  function lookup(id, manual, show) {
    const key = coverKey(id)
    let cancelled = false
    let timer
    async function start() {
      if (cancelled) return
      if (remember) await enableCoverCache()
      if (cancelled) return
      const cached = recent.get(key)
      if (cached) {
        cached.then((image) => {
          if (!cancelled) show(image)
        })
        return
      }
      if (!navigator.onLine) return show(null)
      // Never queue a run through the library. A delayed lookup is cancelled
      // as soon as its book closes. At most one new cover starts every 2s.
      if (pending) return pending.then(start)
      const wait = nextStart - Date.now()
      if (wait > 0) {
        timer = setTimeout(start, wait)
        return
      }
      nextStart = Date.now() + 2000
      pending = loadImage('https://covers.logoscdn.com/' + encodeURIComponent(key) + '/cover.jpg')
      recent.set(key, pending)
      if (recent.size > 48) recent.delete(recent.keys().next().value)
      pending.then((image) => {
        pending = null
        // A no-CORS response has no readable status. A failed decode is a miss.
        if (!image && remember) clearCoverCache(key).catch(() => {})
        if (!cancelled) show(image)
      })
    }
    if (manual || recent.has(key)) start()
    else timer = setTimeout(start, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }

  async function restore(books, files) {
    const entries = await cachedCovers()
    if (!entries.size) return new Map()
    const strips = new Map()
    const matches = []
    for (const book of books) {
      if (!/^LLS:/i.test(book.id) || files.has(book.id)) continue
      const key = coverKey(book.id)
      const url = entries.get(key)
      if (!url) continue
      // These URLs are random local handles. A miss cannot start a remote lookup.
      if (!recent.has(key)) recent.set(key, loadImage(url))
      matches.push({ id: book.id, key })
    }
    for (const { id, key } of matches) {
      const image = await recent.get(key)
      if (image) strips.set(id, sampleCover(image))
      else {
        recent.delete(key)
        await clearCoverCache(key).catch(() => {})
      }
    }
    return strips
  }
  return { lookup, restore }
}

export { sampleCover } from './cover-sampler.js'

export const CoverStrips = createContext(new Map())

export function useCoverSession({ automatic, online, saved, books, remember, files, saveFile }) {
  const [covers, setCovers] = useState(() => coverLookup(remember))
  const [restored, setRestored] = useState(new Map())
  const [choices, setChoices] = useState(new Map())
  useEffect(() => {
    if (!remember || !online || !books.length) return
    let active = true
    covers
      .restore(books, files)
      .then((strips) => {
        if (active) setRestored(strips)
      })
      .catch(() => {}) // A disabled cache cannot prevent the library from opening.
    return () => {
      active = false
    }
  }, [covers, books, remember, online, files])
  async function clearCache() {
    await clearCoverCache()
    setCovers(coverLookup(remember))
    setRestored(new Map())
    setChoices((old) => new Map([...old].filter(([, choice]) => choice.manual)))
  }
  async function changeFile(id, file) {
    await saveFile(id, file)
    setChoices((old) => {
      if (old.get(id)?.manual || !old.has(id)) return old
      const next = new Map(old)
      next.delete(id)
      return next
    })
  }
  const update = useCallback(
    (id, strip, manual = true) => {
      setChoices((previous) => {
        if (!manual && previous.has(id)) return previous
        if (strip && strip === saved.get(id)) {
          const next = new Map(previous)
          next.delete(id)
          return next
        }
        return new Map(previous).set(id, { strip, manual })
      })
    },
    [saved]
  )
  const strips = useMemo(() => {
    const visible = new Map(saved)
    if (automatic) {
      if (online) {
        for (const [id, strip] of restored) if (strip && !saved.has(id)) visible.set(id, strip)
      }
      for (const [id, file] of files) if (!saved.has(id)) visible.set(id, file)
    }
    for (const [id, choice] of choices) {
      if (choice.manual && !choice.strip) visible.delete(id)
      else if (choice.manual || (automatic && !saved.has(id) && choice.strip)) visible.set(id, choice.strip)
    }
    return visible
  }, [choices, automatic, online, saved, restored, files])
  return {
    lookup: covers.lookup,
    clearCache: remember ? clearCache : null,
    files,
    changeFile: saveFile ? changeFile : null,
    strips,
    update,
    saved,
    hasChoice: (id) => choices.has(id) || saved.has(id) || files.has(id) || (online && restored.has(id)),
    manual: (id) => choices.get(id)?.manual,
    reset() {
      setChoices(new Map())
      setRestored(new Map())
    },
  }
}

export function useBookCover(id, lookup, enabled, file) {
  const [manual, setManual] = useState(false)
  const [result, setResult] = useState()
  const available = /^LLS:[\w.:-]+$/i.test(id)
  const requested = !!file || (available && (enabled || manual))
  const source = file || id
  // Never sample the previous image while replacing or removing a local file.
  const image = requested && result?.source === source ? result.image : undefined
  useEffect(() => {
    const show = (image) => setResult({ source, image })
    if (file) {
      const url = URL.createObjectURL(file)
      let active = true
      loadImage(url).then((image) => {
        if (active) show(image)
      })
      return () => {
        active = false
        URL.revokeObjectURL(url)
      }
    }
    if (requested) return lookup(id, manual, show)
  }, [requested, id, manual, lookup, file, source])
  return { available, requested, image, request: () => setManual(true) }
}

export function CoverImage({ image }) {
  const holder = useRef()
  useLayoutEffect(() => {
    holder.current.appendChild(image)
    return () => image.remove()
  }, [image])
  return <div ref={holder} />
}

function CoverStrip({ strip, mask }) {
  const canvas = useRef()
  useLayoutEffect(() => {
    const ctx = canvas.current.getContext('2d')
    if (!ctx) return
    if (strip.canvas) ctx.drawImage(strip.canvas, 0, 0)
    else {
      // Decode saved local colours only for spines currently on screen.
      const pixels = Uint8ClampedArray.from(atob(strip.colours), (c) => c.charCodeAt(0))
      ctx.putImageData(new ImageData(pixels, 1, stripHeight), 0, 0)
    }
  }, [strip])
  return (
    <canvas
      className={mask ? 'cover-ink' : 'cover-strip'}
      aria-hidden="true"
      width="1"
      height={strip.canvas?.height ?? stripHeight}
      ref={canvas}
      style={mask ? { maskImage: 'url(#' + mask + ')' } : undefined}
    />
  )
}

// Keep the drawing and type in the same coordinates as the uncoloured book.
// A second copy of the colour strip supplies contrasting ink only inside the
// lettering. Neither layer needs to read pixels from a cross-origin cover.
export function EstimatedSpine({ strip, w, h, children }) {
  const mask = useId()
  const marks = useRef()
  useLayoutEffect(() => {
    const group = marks.current
    const resize = new ResizeObserver(([{ contentRect }]) => {
      group.setAttribute('transform', `scale(${contentRect.width / w} ${contentRect.height / h})`)
    })
    resize.observe(group.ownerSVGElement)
    return () => resize.disconnect()
  }, [w, h])
  return (
    <>
      <CoverStrip strip={strip} />
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        width="100%"
        height="100%"
        className="spine-art"
      >
        <rect width={w} height={h} fill="#15172015" />
        <g className="cover-marks">{children}</g>
        <mask id={mask} maskUnits="userSpaceOnUse">
          <g ref={marks} className="cover-letters">
            {children}
          </g>
        </mask>
      </svg>
      <CoverStrip strip={strip} mask={mask} />
    </>
  )
}
