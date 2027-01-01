import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright-core'
import { readBackup } from '../prototype/backup.js'
import { findBrowser } from '../scripts/browser.mjs'
import { catalog } from './local-catalog.mjs'

const root = new URL('../', import.meta.url)
const offline = new URL('Folio-blank.html', root).href
const { version } = JSON.parse(await readFile(new URL('package.json', root)))
const password = 'test-only-password'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const spine = (page, id) => page.locator('.spine[data-book="LLS:' + id + '"]')
const shelf = (page, name) => page.locator('.shelf-link').filter({ hasText: name })
const working = (page, n) =>
  page.getByRole('button', { name: new RegExp('^Working Shelf\\s*' + n + '$') }).waitFor()
const saved = (page) => page.locator('.topbar .server-badge').filter({ hasText: 'Folio Server' }).waitFor()
const focus = (page) => page.evaluate(() => window.dispatchEvent(new Event('focus')))
const fixture = (more = false) => ({
  name: 'Books.xml',
  mimeType: 'application/xml',
  buffer: Buffer.from(
    '<library><!-- do not send the XML -->' +
      '<book id="LLS:ONE"><title>Letters</title><author>Reader, Test</author><lastupdated>2025</lastupdated></book>' +
      '<book id="LLS:TWO"><title>Romans</title></book>' +
      (more ? '<book id="LLS:NEW"><title>Reading Romans</title></book>' : '') +
      '</library>'
  ),
})

let browser, release
before(async () => {
  execFileSync(process.execPath, ['build.mjs', '--server'], { cwd: root })
  release = unzipSync(await readFile(new URL('output/Folio-Server.zip', root)))
  browser = await chromium.launch({ executablePath: findBrowser(chromium.executablePath()) })
})
after(() => browser?.close())

async function serve(t) {
  const dir = await mkdtemp(join(tmpdir(), 'Folio server test '))
  for (const [name, bytes] of Object.entries(release)) await writeFile(join(dir, name), bytes)
  const portCheck = createServer()
  portCheck.listen(0, '127.0.0.1')
  await once(portCheck, 'listening')
  const port = portCheck.address().port
  await new Promise((res) => portCheck.close(res))
  const child = spawn(process.execPath, [join(dir, 'server.js')], {
    windowsHide: true,
    env: {
      ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('FOLIO_'))),
      FOLIO_PORT: String(port),
      FOLIO_PASSWORD: password,
    },
  })
  let output = ''
  child.stderr.on('data', (data) => {
    output += data
  })
  const closed = once(child, 'close')
  t.after(async () => {
    child.kill()
    await closed
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const url = 'http://127.0.0.1:' + port
  const first = await Promise.race([once(child.stdout, 'data'), closed])
  assert.ok(first[0]?.toString().includes(url), output || 'Packaged server did not start')
  return url
}

async function open(t, url) {
  const page = await browser.newPage({
    colorScheme: 'light',
    viewport: { width: 1440, height: 900 },
    ...(url === offline ? { offline: true } : { httpCredentials: { username: 'folio', password } }),
  })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== new URL(url).origin)
      errors.push(req.url())
  })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(url)
  return page
}
async function importXML(page, replace = false) {
  if (replace) await button(page, 'Import library').click()
  await page.locator('input[accept*=".xml"]').setInputFiles(fixture(replace))
  await page.getByLabel('Look up cover images').uncheck()
  await button(page, replace ? 'Replace library' : 'Open library').click()
  await page.locator('.topbar').waitFor()
  await page.locator('dialog').waitFor({ state: 'detached' })
}
async function download(page) {
  const pending = page.waitForEvent('download')
  await button(page, 'Save full backup').click()
  const file = await pending
  assert.match(file.suggestedFilename(), /^Folio-.*\.folio$/)
  return {
    buffer: await readFile(await file.path()),
    name: 'Library.folio',
    mimeType: 'application/octet-stream',
  }
}

test('the advanced ZIP is blank, includes only the launchers and runtime, and leaves the offline app independent', async () => {
  assert.deepEqual(Object.keys(release).sort(), [
    '.dockerignore',
    'Dockerfile',
    'Folio.html',
    'README.md',
    'Start-Linux.sh',
    'Start-Mac.command',
    'Start-Windows.bat',
    'compose.yaml',
    'package.json',
    'server.js',
  ])
  const html = Buffer.from(release['Folio.html']).toString()
  assert.ok(html.includes('data-version="' + version + '" data-server'))
  assert.match(html, /data-name="" data-opening="" id="library"><\/script>/)
  assert.doesNotMatch(html, /LogosLibrary-\d{4}-|indexedDB\.open/)
  assert.equal(JSON.parse(Buffer.from(release['package.json'])).version, version)
  assert.doesNotMatch(
    await readFile(new URL(offline), 'utf8'),
    /X-Folio-Version|\/api\/state|data-server[ >]/
  )
})

test('the packaged server restores recent covers only in the browser that requested them', async (t) => {
  const url = await serve(t)
  const page = await browser.newPage({ httpCredentials: { username: 'folio', password } })
  t.after(() => page.close())
  page.setDefaultTimeout(8000)
  const lookups = []
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', { value: true })
  })
  await page.context().route('https://covers.logoscdn.com/**', (route) => {
    lookups.push(route.request().url())
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="120"><rect width="80" height="120" fill="green"/></svg>',
    })
  })
  await page.goto(url)
  await page.locator('input[accept*=".xml"]').setInputFiles(fixture())
  await button(page, 'Open library').click()
  const first = spine(page, 'ONE')
  await first.click()
  await page.locator('.preview .cover img').waitFor()
  await button(page, 'Close').click()
  await page.reload()
  await first.locator('.cover-strip').waitFor()
  await first.click()
  await page.locator('.preview .cover img').waitFor()
  assert.equal(await page.locator('.cover-file').count(), 0)
  await button(page, 'Close').click()
  const other = await open(t, url)
  await spine(other, 'ONE').waitFor()
  assert.equal(await other.locator('.cover-strip').count(), 0)
  await button(other, 'Settings').click()
  const setup = await readBackup(new Blob([(await download(other)).buffer]))
  assert.deepEqual(setup.artwork, [])
  assert.deepEqual(setup.strips, [])
  assert.deepEqual(lookups, ['https://covers.logoscdn.com/lls_one/cover.jpg'])
})

test('two browsers share edits, photos, locally sampled strips, smart matches and new books through the packaged server', async (t) => {
  const url = await serve(t)
  const a = await open(t, url)
  const b = await open(t, url)
  await b.locator('.welcome').waitFor()
  assert.equal(await a.locator('.folio-version').innerText(), 'Folio v' + version)
  await a.getByText('Your library is saved on your Folio server.', { exact: false }).waitFor()
  const writes = []
  a.on('request', (req) => {
    if (req.method() === 'PUT') writes.push([new URL(req.url()).pathname, req.postDataBuffer()])
  })
  await importXML(a)
  assert.doesNotMatch(writes[0][1].toString(), /do not send the XML|<library>/)
  await focus(b)
  await b.locator('.topbar').waitFor()
  await button(a, 'All books').click()
  await spine(a, 'ONE').press('w')
  await working(a, 1)
  await saved(a)
  await focus(b)
  await working(b, 1)
  await button(a, 'Settings').click()
  await a.locator('#launch').selectOption('desktop')
  await button(a, 'Done').click()
  await spine(a, 'ONE').click()
  await a.locator('.spine-editor summary').click()
  const image = Buffer.from(
    await a.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 76
      canvas.height = 160
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#317452'
      ctx.fillRect(0, 0, 76, 160)
      return canvas.toDataURL('image/png').split(',')[1]
    }),
    'base64'
  )
  await a
    .locator('.spine-editor input[type=file]')
    .setInputFiles({ name: 'Spine.png', mimeType: 'image/png', buffer: image })
  await a.locator('.preview .spine-photo').waitFor()
  await button(a, 'Close').click()
  await button(a, 'Refresh Spines').click()
  await a.locator('input[accept*=".db"]').setInputFiles({
    name: 'catalog.db',
    mimeType: 'application/octet-stream',
    buffer: catalog([
      ['LLS:ONE', image],
      ['LLS:TWO', image],
    ]),
  })
  await a.getByText(/saved on your Folio server\. Run this again/).waitFor()
  await button(a, 'Close').click()
  const batch = writes.find(([path]) => path === '/api/strips')[1]
  const [strip] = JSON.parse(batch)
  assert.equal(strip.id, 'LLS:TWO')
  assert.deepEqual(Object.keys(strip).sort(), ['colours', 'digest', 'id'])
  assert.ok(!writes.some(([, body]) => body.includes('SQLite format 3')))
  await a.getByLabel('Search entire library').fill('Romans')
  await button(a, 'Save Smart Shelf').click()
  await a.getByLabel('Shelf name').fill('Roman letters')
  await button(a, 'Create Smart Shelf').click()
  await saved(a)
  await focus(b)
  await shelf(b, 'Roman letters').waitFor()
  await button(b, 'All books').click()
  await b.waitForFunction(() => document.querySelector('.spine-photo')?.naturalWidth === 76)
  await button(b, 'Settings').click()
  assert.equal(await b.locator('#launch').inputValue(), 'web')
  await button(b, 'Done').click()
  await importXML(a, true)
  await focus(b)
  await shelf(b, 'Roman letters').filter({ hasText: '2' }).click()
  await spine(b, 'NEW').waitFor()
  const prefs = await b.evaluate(() =>
    JSON.parse(localStorage.getItem(document.documentElement.dataset.profile))
  )
  assert.deepEqual(Object.keys(prefs).sort(), ['appearance', 'language', 'target'])
  await button(a, 'Backup and restore').click()
  const file = await download(a)
  const backup = await readBackup(new Blob([file.buffer]))
  assert.deepEqual(backup.library.arrivals, ['LLS:NEW'])
  assert.equal(backup.library.records[0].lastUpdated, '2025')
  assert.deepEqual(backup.workspace.desk, ['LLS:ONE'])
  assert.equal(backup.workspace.target, 'desktop')
  assert.deepEqual(backup.workspace.projects[0].ids.sort(), ['LLS:NEW', 'LLS:TWO'])
  assert.deepEqual(backup.strips, [strip])
  assert.deepEqual(Buffer.from(await backup.artwork[0].file.arrayBuffer()), image)
  const local = await open(t, offline)
  await local.locator('input[accept=".folio"]').setInputFiles(file)
  await button(local, 'Restore setup').click()
  await working(local, 1)
  await shelf(local, 'Roman letters').filter({ hasText: '2' }).click()
  await spine(local, 'NEW').waitFor()
  await local.reload()
  await button(local, 'Settings').click()
  const portable = await download(local)
  const fromBrowser = await readBackup(new Blob([portable.buffer]))
  assert.deepEqual(fromBrowser.workspace.desk, backup.workspace.desk)
  const fresh = await open(t, await serve(t))
  await fresh.locator('input[accept=".folio"]').setInputFiles(portable)
  const restored = fresh.waitForResponse((response) => new URL(response.url()).pathname === '/api/restore')
  await button(fresh, 'Restore setup').click()
  assert.equal((await restored).status(), 200)
  await working(fresh, 1)
  await fresh.reload()
  await button(fresh, 'All books').click()
  await fresh.waitForFunction(() => document.querySelector('.spine-photo')?.naturalWidth === 76)
  await button(fresh, 'Settings').click()
  const roundtrip = await readBackup(new Blob([(await download(fresh)).buffer]))
  assert.deepEqual(roundtrip.library, backup.library)
  assert.deepEqual(roundtrip.workspace, backup.workspace)
  assert.deepEqual(roundtrip.strips, backup.strips)
  assert.deepEqual(Buffer.from(await roundtrip.artwork[0].file.arrayBuffer()), image)
})

test('preview and cancel stay local, and a stale restore cannot overwrite a more recent shelf edit', async (t) => {
  const url = await serve(t)
  const a = await open(t, url)
  await importXML(a)
  const b = await open(t, url)
  await button(a, 'Settings').click()
  const file = await download(a)
  const attempts = []
  a.on('request', (r) => {
    if (r.url().endsWith('/api/restore')) attempts.push(r.method())
  })
  const pick = () => a.locator('dialog input[accept*=".folio"]').setInputFiles(file)
  await pick()
  await a.locator('.restore-review').getByText('Changes apply to every device using this server.').waitFor()
  await button(a, 'Cancel').click()
  await pick()
  await button(b, 'All books').click()
  await spine(b, 'TWO').press('w')
  await working(b, 1)
  await saved(b)
  await focus(a)
  assert.deepEqual(attempts, [])
  await button(a, 'Replace setup').click()
  await a
    .locator('dialog .server-notice')
    .getByText(/another device/)
    .waitFor()
  assert.deepEqual(attempts, ['PUT'])
  await button(a, 'Reload').click()
  await working(a, 1)
  await button(a, 'Settings').click()
  await pick()
  const uploading = new Promise((resolve) => a.route('**/api/restore', resolve, { times: 1 }))
  await button(a, 'Replace setup').click()
  const held = await uploading
  try {
    await a.keyboard.press('Escape')
    assert.ok(await a.locator('.restore-review').isVisible())
    assert.ok(await button(a, 'Close').isDisabled())
    assert.ok(await a.locator('.app').evaluate((element) => element.inert))
  } finally {
    await held.continue()
  }
  await working(a, 0)
  await focus(b)
  await working(b, 0)
  await b.reload()
  await working(b, 0)
})

test('interrupted saves can be retried, rapid edits stay ordered and sample changes never reach SQLite', async (t) => {
  const url = await serve(t)
  const a = await open(t, url)
  await importXML(a)
  const b = await open(t, url)
  await button(a, 'All books').click()
  await a.context().setOffline(true)
  await spine(a, 'ONE').press('w')
  await a
    .locator('.server-notice')
    .getByText(/haven’t been saved/)
    .waitFor()
  await working(b, 0)
  await a.context().setOffline(false)
  await button(a, 'Try again').click()
  await a.locator('.server-notice').waitFor({ state: 'hidden' })
  await saved(a)
  await focus(b)
  await working(b, 1)
  await a.route('**/api/workspace', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 180))
    await route.continue()
  })
  await spine(a, 'TWO').press('w')
  await spine(a, 'ONE').press('w')
  await saved(a)
  await a.reload()
  await working(a, 1)
  await a.locator('.spine[data-book="LLS:TWO"] .ribbon').waitFor()
  const sample = await open(t, url + '/#sample')
  await sample.locator('.sample-mode').waitFor()
  const writes = []
  sample.on('request', (r) => {
    if (r.method() !== 'GET') writes.push(r.url())
  })
  await button(sample, 'Switch to dark mode').click()
  await button(sample, 'Exit sample').click()
  await working(sample, 1)
  assert.deepEqual(writes, [])
  assert.equal(await sample.locator('html').getAttribute('data-theme'), 'light')
})

test('an unavailable server offers a retry instead of opening a second empty library', async (t) => {
  const url = await serve(t)
  const a = await open(t, url)
  await importXML(a)
  await a.route('**/api/state', (route) => route.abort(), { times: 1 })
  await a.reload()
  await a.getByText(/Can’t reach Folio Server/).waitFor()
  assert.equal(await a.locator('input[accept*=".xml"]').count(), 0)
  await button(a, 'Try again').click()
  await a.locator('.topbar').waitFor()
})
