import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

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

// Start just inside the jacket to avoid scanner shadows and edge trim. Use
// the original image dimensions, independent of the preview size and lighting.
// Remote artwork can be drawn without permission to read or export its pixels.
export function sampleCover(image, position = 6) {
  const x = Math.round(((image.naturalWidth - 1) * position) / 100)
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = Math.min(320, image.naturalHeight)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(image, x, 0, 1, image.naturalHeight, 0, 0, 1, canvas.height)
  return { canvas, position }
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
  return { lookup, strips, update, reset: () => setChoices(new Map()) }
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

export function CoverStrip({ strip }) {
  const canvas = useRef()
  useLayoutEffect(() => {
    canvas.current.getContext('2d')?.drawImage(strip.canvas, 0, 0)
  }, [strip])
  return (
    <canvas className="cover-strip" aria-hidden="true" width="1" height={strip.canvas.height} ref={canvas} />
  )
}
