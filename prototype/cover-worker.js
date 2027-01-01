import { coverCache, maxAge, previewPath } from './cover-cache.js'

const scope = self.registration.scope
const prefix = scope + previewPath
const cacheName = coverCache(scope)
const limit = 16
let writing = Promise.resolve()

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

async function save(cache, key, response) {
  const kept = []
  for (const entry of await cache.keys()) {
    const params = new URL(entry.url).searchParams
    if (params.get('key') === key || Number(params.get('at')) < Date.now() - maxAge)
      await cache.delete(entry)
    else kept.push(entry)
  }
  while (kept.length >= limit) await cache.delete(kept.shift())
  const target = new URL(prefix + crypto.randomUUID())
  target.searchParams.set('key', key)
  target.searchParams.set('at', Date.now())
  await cache.put(target, response.clone())
}

async function remember(request, key) {
  // Open before the fetch. Clearing this cache while a request is in flight
  // detaches the old handle so the pending response cannot repopulate it.
  const pending = Promise.resolve().then(() => caches.open(cacheName)).catch(() => null)
  const response = await fetch(request)
  const cache = await pending
  if (cache && (response.ok || response.type === 'opaque')) {
    // Share the limit across tabs. A full cache must never break a lookup.
    writing = writing.then(() => save(cache, key, response)).catch(() => {})
    await writing
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.destination !== 'image' || request.mode !== 'no-cors') return
  if (request.url.startsWith(prefix)) {
    // Cache-only replays must never contact Logos, even after an eviction.
    event.respondWith(
      caches.match(request, { cacheName, ignoreSearch: true }).then((image) => image || Response.error())
    )
    return
  }
  const url = new URL(request.url)
  if (url.origin !== 'https://covers.logoscdn.com' || url.search) return
  const match = url.pathname.match(/^\/(lls_(?:[\w.-]|%3A)+)\/cover\.jpg$/i)
  if (match) event.respondWith(remember(request, decodeURIComponent(match[1])))
})
