import { t } from './i18n.js'
import { gunzipSync } from 'fflate'
import { serverMode, storage } from './storage.js'
import { sampleCover, stripHeight } from './cover-sampler.js'

function imageType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg'
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  if (
    String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP'
  )
    return 'image/webp'
  return null
}

// A course or a boxed set can reuse the same artwork. Decode each distinct
// cover once per refresh and retain only its compact colour strip.
async function generateBatch(batch, palettes) {
  const needed = new Map()
  for (const { digest, bytes } of batch) {
    if (bytes && !palettes.has(digest)) needed.set(digest, bytes)
  }
  if (needed.size) await drawStrips([...needed], palettes)
  return batch.map(({ id, status, digest }) => {
    if (!digest) return { id, status }
    const colours = palettes.get(digest)
    if (!colours) return { id, status: 'unreadable' }
    return { id, status, row: { id, digest, colours } }
  })
}

// Keep local pixel reads out of the online cover path. Reading each strip
// separately can force a graphics sync per book, so stack a batch vertically.
async function drawStrips(images, palettes) {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = stripHeight * images.length
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error(t('Couldn’t open the drawing surface. Close other tabs and try again.'))
  const valid = await Promise.all(
    images.map(async ([, bytes], index) => {
      const type = imageType(bytes)
      const bitmap = type && (await createImageBitmap(new Blob([bytes], { type })).catch(() => null))
      if (!bitmap) return false
      try {
        if (bitmap.width <= 10 || bitmap.height <= 10) return false
        const strip = sampleCover(bitmap)
        if (!strip) throw Error(t('Couldn’t draw the next spine. Close other tabs and try again.'))
        ctx.drawImage(strip.canvas, 0, index * stripHeight)
        return true
      } finally {
        bitmap.close()
      }
    })
  )
  const pixels = ctx.getImageData(0, 0, 1, canvas.height).data
  const length = stripHeight * 4
  images.forEach(([digest], i) => {
    const colours = pixels.subarray(i * length, (i + 1) * length)
    palettes.set(digest, valid[i] ? btoa(String.fromCharCode(...colours)) : null)
  })
}

function readBatch(worker, message, signal) {
  return new Promise((resolve, reject) => {
    signal.onabort = () => reject(signal.reason)
    worker.onmessage = ({ data }) => (data.error ? reject(Error(t(data.error))) : resolve(data))
    worker.onerror = () =>
      reject(
        Error(t('This browser couldn’t start the local catalogue reader. Try an up-to-date desktop browser.'))
      )
    const transfer = message?.file instanceof Uint8Array ? [message.file.buffer] : []
    worker.postMessage(message, transfer)
  })
}

export async function refreshSpines(file, jobs, signal, progress) {
  const signature = await file.slice(0, 16).text()
  if (signature !== 'SQLite format 3\0')
    throw Error(t('Choose catalog.db from the LibraryCatalog folder in your Logos profile.'))
  signal.throwIfAborted()
  const code = gunzipSync(Uint8Array.from(atob(FOLIO_REFRESH_WORKER), (c) => c.charCodeAt(0)))
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  let worker
  try {
    // A file:// WebKit worker can't access a File from its parent page.
    if (location.protocol === 'file:') file = new Uint8Array(await file.arrayBuffer())
    signal.throwIfAborted()
    worker = new Worker(url)
    const palettes = new Map()
    let request = { file, jobs }
    while (!signal.aborted) {
      const { batch, done } = await readBatch(worker, request, signal)
      request = null
      const results = await generateBatch(batch, palettes)
      signal.throwIfAborted()
      const rows = results.filter((r) => r.row).map((r) => r.row)
      if (rows.length) {
        try {
          await storage.saveStrips(rows)
        } catch (error) {
          if (serverMode) throw error
          throw Error(
            t('Couldn’t save more spines. Check browser storage permissions and free space, then try again.')
          )
        }
      }
      // Count a change only after the transaction has committed. Cancellation
      // during a write leaves exactly these completed books ready for resume.
      progress(results, rows)
      if (done) return
    }
  } finally {
    signal.onabort = null
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}
