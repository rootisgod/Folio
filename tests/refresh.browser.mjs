import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { catalog } from './local-catalog.mjs'
import { readBackup } from '../prototype/backup.js'
import { chromium } from 'playwright-core'
import { findBrowser } from '../scripts/browser.mjs'

let browser
before(async () => {
  browser = await chromium.launch({ executablePath: findBrowser(chromium.executablePath()) })
})
after(() => browser?.close())

const button = (page, name) => page.getByRole('button', { name, exact: true })
const spine = (page, id) => page.locator('.spine[data-book="LLS:' + id + '"]')
const choose = (page, buffer) =>
  page.locator('dialog input[accept*=".db"]').setInputFiles({
    name: 'catalog.db',
    mimeType: 'application/octet-stream',
    buffer,
  })
const xml = (ids) =>
  Buffer.from(
    '<library>' +
      ids
        .map(
          (id) =>
            '<book id="LLS:' +
            id +
            '"><title>Example ' +
            id +
            '</title>' +
            (id === 'TNTC1'
              ? '<series>Tyndale Commentaries</series>'
              : id.startsWith('SET')
                ? '<series>My collection</series>'
                : '') +
            '</book>'
        )
        .join('') +
      '</library>'
  )
async function load(page, ids, initial = true, covers = true) {
  if (!initial) await button(page, 'Import library').click()
  await page.locator('input[accept*=".xml"]').setInputFiles({
    name: 'Library.xml',
    mimeType: 'application/xml',
    buffer: xml(ids),
  })
  if (!covers) await page.getByLabel('Look up cover images').uncheck()
  await button(page, initial ? 'Open library' : 'Replace library').click()
  await button(page, 'All books').click()
  await page.locator('.spine').first().waitFor()
}

async function setup(t) {
  const page = await browser.newPage({ viewport: { width: 1300, height: 840 } })
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.context().route(/^https?:/, (r) => {
    errors.push(r.request().url())
    return r.abort()
  })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(new URL('../Folio-blank.html', import.meta.url).href)
  const covers = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 120
    c.height = 180
    const ctx = c.getContext('2d')
    return ['#118384', '#ba202e'].map((colour) => {
      ctx.fillStyle = colour
      ctx.fillRect(0, 0, 120, 180)
      ctx.fillStyle = '#161015'
      ctx.fillRect(0, 0, 16, 180)
      return c.toDataURL('image/jpeg').split(',')[1]
    })
  })
  const [teal, red] = covers.map((s) => Buffer.from(s, 'base64'))
  return { page, teal, red }
}

async function result(page, expected) {
  await page.getByRole('heading', { name: 'Refresh complete' }).waitFor()
  const dialog = page.getByRole('dialog')
  for (const [name, value] of Object.entries(expected)) {
    const label = dialog.getByText(name, { exact: true })
    assert.equal(await label.locator('..').locator('dd').innerText(), String(value), name)
  }
  await button(dialog, 'Done').click()
}

async function colour(page, id) {
  return spine(page, id)
    .locator('.cover-strip')
    .evaluate((el) => {
      const [r, g] = el.getContext('2d').getImageData(0, 40, 1, 1).data
      return r > g ? 'red' : 'teal'
    })
}

test('Refresh Spines matches the full library offline, persists colour bands and only regenerates changed and new books', async (t) => {
  const { page, teal, red } = await setup(t)
  const ids = ['FIRST', 'SECOND', 'TNTC1', '14.0.1', 'NOIMAGE', 'INVALID', 'NONE']
  await load(page, ids)
  const rows = [
    ['lls:second', red],
    ['LLS:14.0.1', red],
    ['LLS:TNTC1', teal],
    ['LLS:OTHER', red],
    ['LLS:FIRST', teal],
    ['LLS:NOIMAGE', null],
    ['LLS:INVALID', Buffer.from('bad image')],
  ]
  await page.getByLabel('Search entire library').fill('First')
  await button(page, 'Refresh Spines').click()
  await choose(page, catalog(rows))
  await result(page, { New: 2, Updated: 0, Unchanged: 0, Protected: 2, Missing: 2, Unreadable: 1 })
  await page.getByLabel('Search entire library').fill('')
  assert.equal(await colour(page, 'FIRST'), 'teal')
  assert.equal(await colour(page, 'SECOND'), 'red')
  assert.equal(await page.locator('.spine .cover-strip').count(), 2)
  await page.reload()
  assert.equal(await colour(page, 'FIRST'), 'teal')
  await page.evaluate(() => {
    const original = window.createImageBitmap
    window.decodes = 0
    window.createImageBitmap = (...args) => {
      window.decodes++
      return original.apply(window, args)
    }
  })
  await button(page, 'Refresh Spines').click()
  await choose(page, catalog(rows))
  await result(page, { New: 0, Updated: 0, Unchanged: 2 })
  assert.equal(await page.evaluate(() => window.decodes), 0)
  await load(page, [...ids, 'EXTRA'], false)
  rows[0][1] = teal
  rows.push(['LLS:EXTRA', red])
  await button(page, 'Refresh Spines').click()
  await choose(page, catalog(rows))
  await result(page, { New: 1, Updated: 1, Unchanged: 1, Protected: 2, Missing: 2, Unreadable: 1 })
  assert.equal(await page.evaluate(() => window.decodes), 2)
  assert.equal(await colour(page, 'SECOND'), 'teal')
  assert.equal(await colour(page, 'EXTRA'), 'red')
})

test('cancel keeps committed work, Resume finishes it, and a reopened library can pick up after an interruption', async (t) => {
  const { page, teal, red } = await setup(t)
  const ids = Array.from({ length: 65 }, (_, i) => 'BULK' + i)
  await load(page, ids)
  async function interrupt(image) {
    const file = catalog(ids.map((id) => ['LLS:' + id, image]))
    await button(page, 'Refresh Spines').click()
    // Cancel as soon as the first progress update has painted, regardless of CPU speed.
    await page.evaluate(() => {
      const dlg = document.querySelector('dialog')
      const observer = new MutationObserver(() => {
        if (dlg.querySelector('progress')?.value > 0) {
          observer.disconnect()
          Array.from(dlg.querySelectorAll('button'))
            .find((b) => b.textContent === 'Cancel')
            .click()
        }
      })
      observer.observe(dlg, { subtree: true, attributes: true, childList: true, characterData: true })
    })
    await choose(page, file)
    await page.getByRole('heading', { name: 'Refresh paused' }).waitFor()
    const saved = await page.getByRole('progressbar').evaluate((el) => el.value)
    assert.ok(saved > 0 && saved < ids.length)
    return { file, saved }
  }
  const first = await interrupt(teal)
  assert.equal(await page.locator('.spine .cover-strip').count(), first.saved)
  await button(page, 'Resume').click()
  await result(page, { New: ids.length, Unchanged: 0, Updated: 0 })
  const { file, saved } = await interrupt(red)
  await button(page, 'Done').click()
  await page.reload()
  await button(page, 'Refresh Spines').click()
  await choose(page, file)
  await result(page, { New: 0, Unchanged: saved, Updated: ids.length - saved })
  assert.equal(await colour(page, 'BULK0'), 'red')
})

test('series choices, manual colour changes, illustrated overrides and personal photos are protected', async (t) => {
  const { page, teal, red } = await setup(t)
  const ids = ['SET1', 'SET2', 'PHOTO', 'FIRST', 'SECOND', 'THIRD']
  await load(page, ids, true, false)
  await spine(page, 'SET1').click()
  await page.locator('.spine-editor summary').click()
  await page.getByLabel('Design for My collection').selectOption('green')
  await button(page, 'Close').click()
  await spine(page, 'PHOTO').click()
  await page.locator('.spine-editor summary').click()
  await page.locator('.spine-editor input[type=file]').setInputFiles({
    name: 'My spine.jpg',
    mimeType: 'image/jpeg',
    buffer: teal,
  })
  await page.locator('.preview .spine-photo').waitFor()
  await button(page, 'Close').click()
  const make = (image) => catalog(ids.map((id) => ['LLS:' + id, image]))
  await button(page, 'Refresh Spines').click()
  await choose(page, make(teal))
  await result(page, { New: 3, Protected: 3 })
  await spine(page, 'FIRST').click()
  await page.getByText('Saved local spine', { exact: true }).waitFor()
  await button(page, 'Restore illustrated spine').click()
  await button(page, 'Close').click()
  let covers = 0
  await page.route('https://covers.logoscdn.com/**', (route) => {
    covers++
    return route.fulfill({ body: teal, contentType: 'image/jpeg' })
  })
  await spine(page, 'SECOND').click()
  await button(page, 'Look up cover on Logos').click()
  await button(page, 'Adjust colours').click()
  await page.getByRole('slider').press('End')
  await button(page, 'Apply colours').click()
  await button(page, 'Close').click()
  await button(page, 'Refresh Spines').click()
  await choose(page, make(red))
  await result(page, { New: 0, Protected: 5, Updated: 1 })
  assert.equal(await page.locator('.spine .spine-photo').count(), 1)
  assert.equal(await page.locator('.spine .cover-strip').count(), 2)
  assert.equal(await spine(page, 'FIRST').locator('.cover-strip').count(), 0)
  // The adjusted strip is still from a cross-origin cover. Confirm the
  // chosen position without attempting to read the protected pixels.
  await spine(page, 'SECOND').click()
  await button(page, 'Look up cover on Logos').click()
  await button(page, 'Adjust colours').click()
  assert.equal(await page.getByRole('slider').inputValue(), '100')
  await button(page, 'Cancel').click()
  await button(page, 'Close').click()
  assert.equal(await colour(page, 'THIRD'), 'red')
  assert.equal(covers, 1)
})

test('invalid input, a different library and unreadable covers leave saved colours in place', async (t) => {
  const { page, teal } = await setup(t)
  await load(page, ['ONE', 'TWO'])
  await button(page, 'Refresh Spines').click()
  await choose(
    page,
    catalog([
      ['LLS:ONE', teal],
      ['LLS:TWO', teal],
    ])
  )
  await result(page, { New: 2 })
  await button(page, 'Refresh Spines').click()
  await choose(page, xml(['ONE']))
  await page
    .getByRole('alert')
    .filter({ hasText: /catalog.db/ })
    .waitFor()
  await button(page, 'Choose another file').click()
  await choose(page, Buffer.from('SQLite format 3\0bad'))
  await page.getByRole('alert').waitFor()
  await button(page, 'Choose another file').click()
  await choose(
    page,
    catalog([
      ['LLS:UNRELATED', teal],
      ['LLS:TWO', Buffer.from([255, 216, 255, 0])],
    ])
  )
  await result(page, { New: 0, Updated: 0, Missing: 1, Unreadable: 1 })
  await page.reload()
  assert.equal(await colour(page, 'ONE'), 'teal')
  assert.equal(await colour(page, 'TWO'), 'teal')
})

test('full backup takes compact local colours to another browser without including any covers', async (t) => {
  const { page, teal } = await setup(t)
  await load(page, ['ONE', 'TWO'])
  const file = catalog([['LLS:ONE', teal]])
  await button(page, 'Refresh Spines').click()
  await choose(page, file)
  await result(page, { New: 1, Missing: 1 })
  await button(page, 'Settings').click()
  const pending = page.waitForEvent('download')
  await button(page, 'Save full backup').click()
  const bytes = await readFile(await (await pending).path())
  const saved = await readBackup(new Blob([bytes]))
  assert.equal(saved.strips.length, 1)
  assert.deepEqual(Object.keys(saved.strips[0]).sort(), ['colours', 'digest', 'id'])
  assert.equal(saved.strips[0].colours.length, 432)
  assert.equal(saved.artwork.length, 0)
  assert.doesNotMatch(JSON.stringify(saved), /catalog.db|example\.invalid|logoscdn/)
  const { page: other } = await setup(t)
  await other
    .locator('input[accept=".folio"]')
    .setInputFiles({ name: 'My.folio', mimeType: 'application/octet-stream', buffer: bytes })
  await other.getByText(/1 saved local spine/).waitFor()
  await button(other, 'Restore setup').click()
  await button(other, 'All books').click()
  assert.equal(await colour(other, 'ONE'), 'teal')
  await other.reload()
  await button(other, 'Refresh Spines').click()
  await choose(other, file)
  await result(other, { New: 0, Unchanged: 1, Missing: 1 })
})

test('a storage failure cannot claim unsaved spines, and a shared cover is drawn only once during retry', async (t) => {
  const { page, teal, red } = await setup(t)
  const ids = Array.from({ length: 48 }, (_, i) => 'VOLUME' + i)
  await load(page, ids, true, false)
  await button(page, 'Settings').click()
  await page.getByLabel('Use cover colours for unknown spines').uncheck()
  await button(page, 'Done').click()
  const file = catalog(ids.map((id, i) => ['LLS:' + id, i === 42 ? red : teal]))
  // Fail the second IndexedDB batch. The whole transaction must roll back.
  await page.evaluate(() => {
    let writes = 0
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (++writes === 19) {
        IDBObjectStore.prototype.put = put
        throw new DOMException('No space', 'QuotaExceededError')
      }
      return put.apply(this, args)
    }
  })
  await button(page, 'Refresh Spines').click()
  await choose(page, file)
  await page
    .getByRole('alert')
    .filter({ hasText: /storage/ })
    .waitFor()
  assert.equal(await page.getByRole('progressbar').evaluate((el) => el.value), 16)
  await page.reload()
  await page.locator('.spine .cover-strip').first().waitFor()
  assert.equal(await page.locator('.spine .cover-strip').count(), 16)
  await page.evaluate(() => {
    const original = window.createImageBitmap
    window.decodes = 0
    window.createImageBitmap = (...args) => {
      window.decodes++
      return original.apply(window, args)
    }
  })
  await button(page, 'Refresh Spines').click()
  await choose(page, file)
  await result(page, { New: 32, Unchanged: 16 })
  assert.equal(await page.evaluate(() => window.decodes), 2)
  assert.equal(await colour(page, 'VOLUME42'), 'red')
  assert.equal(await colour(page, 'VOLUME43'), 'teal')
})
