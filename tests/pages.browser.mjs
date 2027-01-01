import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import { findBrowser } from '../scripts/browser.mjs'
import { catalog } from './local-catalog.mjs'

const root = new URL('../', import.meta.url)
const site = new URL('output/pages/', root)
const read = (name) => readFile(new URL(name, site))

test('Pages serves an empty library at a project path and keeps imports in this browser', async (t) => {
  execFileSync(process.execPath, ['build.mjs', '--pages'], { cwd: root })
  assert.deepEqual((await readdir(site)).sort(), [
    '.nojekyll',
    'Folio.zip',
    'folio-covers.js',
    'index.html',
    'rooms.png',
    'shelf.png',
  ])
  const zip = await read('Folio.zip')
  const files = unzipSync(zip)
  assert.deepEqual(Object.keys(files), ['Folio.html'])
  const offline = Buffer.from(files['Folio.html']).toString()
  const web = (await read('index.html')).toString()
  const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
  for (const html of [web, offline]) {
    assert.doesNotMatch(html, /X-Folio-Version|\/api\/state|data-server[ >]/)
    assert.ok(html.includes('data-version="' + version + '"'), 'The website and ZIP identify the same release')
    assert.match(html, /data-name="" data-opening="" id="library"><\/script>/)
    assert.doesNotMatch(html, /LogosLibrary-\d{4}-\d\d-\d\d\.xml/)
  }
  assert.doesNotMatch(offline, /<html [^>]*data-hosted|url\(\.\//)
  assert.ok(web.length < offline.length / 2, 'Keep large artwork off the welcome screen')

  const browser = await chromium.launch({ executablePath: findBrowser(chromium.executablePath()) })
  t.after(() => browser.close())
  const page = await browser.newPage({ acceptDownloads: true, colorScheme: 'light' })
  // Check the loading screen as well as the finished library on the next visit.
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.loading')) return
      window.openingScheme = getComputedStyle(document.documentElement).colorScheme
      observer.disconnect()
    })
    observer.observe(document, { subtree: true, childList: true })
  })
  page.setDefaultTimeout(6000)
  const unexpected = []
  const requests = []
  page.on('pageerror', (e) => unexpected.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') unexpected.push(m.text())
  })
  // Serve only the exact public paths. Even a query string on a request would send data.
  const assets = new Map([
    ['/Folio/', ['text/html; charset=utf-8', web]],
    ['/Folio/folio-covers.js', ['text/javascript; charset=utf-8', await read('folio-covers.js')]],
    ['/Folio/rooms.png', ['image/png', await read('rooms.png')]],
    ['/Folio/shelf.png', ['image/png', await read('shelf.png')]],
    ['/Folio/Folio.zip', ['application/zip', zip]],
  ])
  const server = createServer((req, res) => {
    if (req.method !== 'GET' || !assets.has(req.url)) {
      unexpected.push(req.url)
      return res.writeHead(404).end()
    }
    requests.push(req.url)
    const [type, content] = assets.get(req.url)
    res.setHeader('Content-Type', type)
    res.end(content)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}/Folio/`
  await page.context().route('**/*', (route) => {
    if (route.request().url().startsWith(base)) return route.continue()
    unexpected.push(route.request().url())
    return route.abort()
  })
  await page.goto(base)
  const download = page.getByRole('link', { name: /download offline zip/i })
  await download.waitFor()
  assert.deepEqual(requests, ['/Folio/'])
  assert.equal(await page.evaluate(() => window.openingScheme), 'light')
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  const pending = page.waitForEvent('download')
  await download.click()
  const copy = await pending
  assert.equal(copy.suggestedFilename(), 'Folio.zip')
  assert.ok((await readFile(await copy.path())).equals(zip))

  await page.locator('.welcome input[accept*=".xml"]').setInputFiles({
    name: 'Private.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      '<library><book id="LLS:INCOMPLETE"/><book id="LLS:PRIVATE"><title>Local example</title></book></library>'
    ),
  })
  await page.getByText('1 row will be skipped').click()
  const skipped = await page.getByRole('list', { name: 'Skipped rows' }).innerText()
  assert.match(skipped, /Record 1.*Missing title.*LLS:INCOMPLETE/)
  await page.getByRole('button', { name: 'Open library' }).click()
  await page.locator('.spine').first().waitFor()
  await page.reload()
  await page.locator('.spine').first().waitFor()
  assert.equal(await page.evaluate(() => window.openingScheme), 'dark')
  await page.getByRole('button', { name: 'Switch to light mode' }).waitFor()
  // Exercise the embedded SQLite worker under the hosted script policy.
  // No extra script, WASM, database or cover request can reach the server.
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.getContext('2d').fillRect(0, 0, 300, 150)
    return canvas.toDataURL().split(',')[1]
  })
  await page.getByRole('button', { name: 'Refresh Spines' }).click()
  await page.locator('dialog input[accept*=".db"]').setInputFiles({
    name: 'catalog.db',
    mimeType: 'application/octet-stream',
    buffer: catalog([['LLS:PRIVATE', Buffer.from(image, 'base64')]]),
  })
  await page.getByRole('heading', { name: 'Refresh complete' }).waitFor()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.locator('.spine .cover-strip').waitFor()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await download.waitFor()
  const settings = page.getByRole('dialog')
  const demoTab = page.context().waitForEvent('page')
  await settings.getByRole('link', { name: 'Explore sample library' }).click()
  const demo = await demoTab
  await demo.getByRole('heading', { level: 1, name: 'Sample library' }).waitFor({ timeout: 6000 })
  assert.equal(await demo.getByRole('button', { name: 'Refresh Spines' }).count(), 0)
  await demo.locator('.spine').first().press('w')
  await demo.getByRole('button', { name: 'Exit sample' }).click()
  await demo.getByRole('heading', { level: 1, name: 'My library' }).waitFor()
  assert.equal(await demo.locator('.spine').getAttribute('data-book'), 'LLS:PRIVATE')
  assert.equal(await demo.locator('.shelf-link small').count(), 0)
  await demo.getByRole('button', { name: /^Working Shelf\s*0$/ }).waitFor()
  await demo.close()
  assert.ok(await settings.isVisible())
  await page.reload()
  await page.locator('.spine').waitFor()
  await page.locator('.spine .cover-strip').waitFor()
  assert.equal(await page.locator('.spine').getAttribute('data-book'), 'LLS:PRIVATE')
  await page.getByRole('button', { name: /^Working Shelf\s*0$/ }).waitFor()
  assert.ok(requests.includes('/Folio/shelf.png'))
  const visitor = await browser.newPage()
  await visitor.goto(base)
  await visitor.locator('.welcome').waitFor({ timeout: 5000 })
  await t.test('a hosted cover survives reopening without a second lookup or a library-wide download', (t) =>
    checkRecentCovers(t, browser, base)
  )
  assert.deepEqual(unexpected, [])
})

async function checkRecentCovers(t, browser, base) {
  const unexpected = []
  const page = await browser.newPage()
  t.after(() => page.close())
  page.setDefaultTimeout(5500)
  const lookups = []
  page.on('pageerror', (error) => unexpected.push(error.message))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', { value: true })
  })
  await page.context().route('https://covers.logoscdn.com/**', (route) => {
    lookups.push([route.request().url(), route.request().headers().referer])
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="120"><rect width="80" height="120" fill="#503875"/></svg>',
    })
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const first = page.locator('.spine[data-book="LLS:ONE"]')
  const second = page.locator('.spine[data-book="LLS:TWO"]')
  await page.goto(base)
  await page.locator('.welcome input[accept*=".xml"]').setInputFiles({
    name: 'Example.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      '<library><book id="LLS:ONE"><title>First</title></book><book id="LLS:TWO"><title>Second</title></book></library>'
    ),
  })
  await button('Open library').click()
  await first.waitFor()
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0)
  // Simulate a full cache without making sixteen lookups. An expired entry
  // should disappear even if it was inserted more recently than the others.
  const name = 'folio-covers-v1:' + base
  await page.evaluate(async (name) => {
    const cache = await caches.open(name)
    for (let i = 0; i <= 16; i++) {
      const url = new URL('folio-cover/' + crypto.randomUUID(), location.href)
      url.searchParams.set('key', 'old' + i)
      url.searchParams.set('at', i === 16 ? Date.now() - 8 * 86400000 : Date.now())
      await cache.put(url, new Response('unused'))
    }
  }, name)
  const saved = () => page.evaluate(async (name) => {
    const cache = await caches.open(name)
    return (await cache.keys()).map((request) => new URL(request.url).searchParams.get('key'))
  }, name)
  await first.click()
  await page.locator('.preview .cover img').waitFor()
  await first.locator('.cover-strip').waitFor()
  assert.deepEqual(await saved(), [...Array.from({ length: 15 }, (_, i) => 'old' + (i + 1)), 'lls_one'])
  await button('Close').click()
  await page.reload()
  await first.locator('.cover-strip').waitFor()
  assert.equal(await second.locator('.cover-strip').count(), 0)
  await first.click()
  const preview = page.locator('.preview .cover img')
  await preview.waitFor()
  assert.match(await preview.getAttribute('src'), /\/Folio\/folio-cover\/[\da-f-]+$/)
  await button('Close').click()
  await button('Settings').click()
  await page.getByLabel('Look up cover images').uncheck()
  await button('Done').click()
  await page.reload()
  await first.click()
  await button('Look up cover on Logos').waitFor()
  assert.equal(await preview.count(), 0)
  assert.equal(await first.locator('.cover-strip').count(), 0)
  await button('Close').click()
  // A cover deliberately kept from a file is separate from the online cache.
  await second.click()
  await page.locator('.cover-file summary').click()
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1])
  await page.locator('.cover-file input').setInputFiles({
    name: 'front.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  })
  await preview.waitFor()
  await button('Close').click()
  await button('Settings').click()
  await page.getByLabel('Look up cover images').check()
  await first.locator('.cover-strip').waitFor()
  await button('Clear recent covers').click()
  await page.getByText('Recent covers cleared.').waitFor()
  await button('Done').click()
  await page.reload()
  await second.locator('.cover-strip').waitFor()
  await second.click()
  await preview.waitFor()
  assert.match(await preview.getAttribute('src'), /^blob:/)
  assert.equal(await first.locator('.cover-strip').count(), 0)
  assert.deepEqual(await saved(), [])
  assert.deepEqual(lookups, [['https://covers.logoscdn.com/lls_one/cover.jpg', undefined]])
  assert.deepEqual(unexpected, [])
}
