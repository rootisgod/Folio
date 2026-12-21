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

function coverLookup() {
  const recent = new Map()
  let pending = null
  let nextStart = 0
  return (id, manual, show) => {
    const key = id.toLowerCase().replace(':', '_')
    let cancelled = false
    let timer
    function start() {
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
}

function surface(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

// Logos covers are drawable but not readable. Darken and lighten compute the
// smaller and larger channel values entirely in the browser's compositor.
// median(a,b,c) = max(min(a,b), min(max(a,b),c)).
function median(image, width, offsets) {
  const { height } = image
  const low = surface(width, height)
  const high = surface(width, height)
  if (!low || !high) return null
  function paint(ctx, sample, mode) {
    ctx.globalCompositeOperation = mode
    ctx.drawImage(image, ...offsets[sample])
  }
  paint(low, 0, 'source-over')
  paint(low, 1, 'darken')
  paint(high, 0, 'source-over')
  paint(high, 1, 'lighten')
  paint(high, 2, 'darken')
  low.globalCompositeOperation = 'lighten'
  low.drawImage(high.canvas, 0, 0)
  return low.canvas
}

export function sampleCover(image, position = null) {
  const { naturalWidth: width, naturalHeight: height } = image
  if (position !== null) {
    // Keep the exact column the reader picked, even at either edge.
    const ctx = surface(1, Math.min(320, height))
    if (!ctx) return null
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(image, Math.round(((width - 1) * position) / 100), 0, 1, height, 0, 0, 1, ctx.canvas.height)
    return { canvas: ctx.canvas, position }
  }

  // Reduce groups of three across the jacket at every height.
  // This rejects isolated trim and lettering while keeping the jacket's bands.
  const ctx = surface(27, 81)
  if (!ctx) return null
  // The cover preview uses paper behind transparent artwork.
  ctx.fillStyle = '#f8f6f0'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
  let strip = ctx.canvas
  for (const columns of [9, 3, 1]) {
    strip = median(strip, columns, [
      [0, 0],
      [-columns, 0],
      [-2 * columns, 0],
    ])
    if (!strip) return null
  }
  // A horizontal line through a title can cover most of the width. Compare
  // nearby rows to remove short streaks without rounding off a colour change.
  const smooth = median(strip, 1, [
    [0, 0],
    [0, -1],
    [0, 1],
  ])
  const canvas =
    smooth &&
    median(smooth, 1, [
      [0, 0],
      [0, -3],
      [0, 3],
    ])
  return canvas && { canvas, position }
}

export const CoverStrips = createContext(new Map())

export function useCoverSession(automatic) {
  const [lookup] = useState(coverLookup)
  const [choices, setChoices] = useState(new Map())
  const update = useCallback((id, strip, manual = true) => {
    setChoices((previous) => {
      if (!manual && previous.has(id)) return previous
      return new Map(previous).set(id, { strip, manual })
    })
  }, [])
  const strips = useMemo(() => {
    const visible = new Map()
    for (const [id, choice] of choices) {
      if (choice.strip && (automatic || choice.manual)) visible.set(id, choice.strip)
    }
    return visible
  }, [choices, automatic])
  return { lookup, strips, update, hasChoice: (id) => choices.has(id), reset: () => setChoices(new Map()) }
}

export function useBookCover(id, lookup, enabled) {
  const [manual, setManual] = useState(false)
  const [image, setImage] = useState()
  const available = /^LLS:[\w.:-]+$/i.test(id)
  const requested = available && (enabled || manual)
  useEffect(() => {
    if (requested) return lookup(id, manual, setImage)
  }, [requested, id, manual, lookup])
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
    canvas.current.getContext('2d')?.drawImage(strip.canvas, 0, 0)
  }, [strip])
  return (
    <canvas
      className={mask ? 'cover-ink' : 'cover-strip'}
      aria-hidden="true"
      width="1"
      height={strip.canvas.height}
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
