// The CDN allows an image to be drawn but not read back. Store the original
// response and replay it as an image. Only an opaque token goes in the image URL.
export const coverCache = (scope) => 'folio-covers-v1:' + scope
export const previewPath = 'folio-cover/'
export const coverKey = (id) => id.toLowerCase().replace(':', '_')
export const maxAge = 7 * 24 * 60 * 60 * 1000

const scope = () => new URL('./', location.href).href
const script = () => scope() + 'folio-covers.js'
const controlling = () => navigator.serviceWorker?.controller?.scriptURL === script()
let installing

// Register on the first actual lookup, never during import or in the sample.
// A private browser or a host missing the worker can still display a cover.
async function install() {
  const workers = navigator.serviceWorker
  if (!workers || !window.caches || location.protocol === 'file:' || controlling()) return
  const current = await workers.getRegistration(scope())
  if (current?.active && current.active.scriptURL !== script()) return
  await workers.register(script(), { scope: scope() })
  if (controlling()) return
  await new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer)
      workers.removeEventListener('controllerchange', finish)
      resolve()
    }
    const timer = setTimeout(finish, 1200)
    workers.addEventListener('controllerchange', finish)
  })
}

export function enableCoverCache() {
  return (installing ??= Promise.race([
    install().catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]))
}

export async function cachedCovers() {
  const saved = new Map()
  try {
    if (!controlling()) return saved
    const cache = await caches.open(coverCache(scope()))
    for (const request of await cache.keys()) {
      const url = new URL(request.url)
      if (!url.href.startsWith(scope() + previewPath)) continue
      if (Number(url.searchParams.get('at')) < Date.now() - maxAge) {
        await cache.delete(request)
        continue
      }
      const key = url.searchParams.get('key')
      url.search = ''
      saved.set(key, url.href)
    }
  } catch {
    // The in-memory lookup works even when persistent storage is blocked.
  }
  return saved
}

export async function clearCoverCache(key) {
  if (!key) return caches.delete(coverCache(scope()))
  if (!controlling()) return
  const cache = await caches.open(coverCache(scope()))
  for (const request of await cache.keys()) {
    if (new URL(request.url).searchParams.get('key') === key) await cache.delete(request)
  }
}
