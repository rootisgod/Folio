import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readBackup } from '../prototype/backup.js'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { findBrowser } from '../scripts/browser.mjs'

let browser
before(async () => {
  browser = await chromium.launch({ executablePath: findBrowser(chromium.executablePath()) })
})
after(() => browser?.close())

const button = (page, name) => page.getByRole('button', { name, exact: true })
const spine = (page, id) => page.locator('.spine[data-book="LLS:' + id + '"]')
const xml = [
  ['FIRST', 'First book', 'Collected studies'],
  ['SECOND', 'Second book', 'Collected studies'],
  ['TNTC1', 'Romans', 'Tyndale Commentaries'],
  ['14.0.1', 'The New Bible Dictionary, Third Edition', ''],
  ['LBD', 'Lexham Bible Dictionary', ''],
  ['SET', 'Volume one', 'Loeb Classical Library'],
  ['MISSING', 'Missing cover', ''],
]
  .map(
    ([id, title, series]) =>
      '<book id="LLS:' +
      id +
      '"><title>' +
      title +
      '</title><series>' +
      series +
      '</series><author>Test, Pat</author></book>'
  )
  .join('')

async function prepare(t, { split = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1320, height: 840 } })
  page.setDefaultTimeout(6500)
  const requests = []
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  // A two-colour jacket with wide trim and a bright mark down the centre.
  // A single column taken 6% in from either edge sees only the trim.
  // Fulfil every image locally, with no CORS header, just like the cover service.
  const png = Buffer.from(
    await page.evaluate((split) => {
      const canvas = document.createElement('canvas')
      canvas.width = 80
      canvas.height = 120
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#1a7870'
      ctx.fillRect(0, 0, 80, 70)
      ctx.fillStyle = '#e33386'
      ctx.fillRect(0, 70, 80, 50)
      ctx.fillRect(36, 0, 8, 70)
      ctx.fillStyle = '#121212'
      ctx.fillRect(0, 0, 10, 120)
      ctx.fillStyle = '#fffdf5'
      ctx.fillRect(70, 0, 10, 120)
      if (split) {
        ctx.fillStyle = '#fff9ed'
        ctx.fillRect(0, 0, 80, 60)
        ctx.fillStyle = '#151922'
        ctx.fillRect(0, 60, 80, 60)
      }
      return canvas.toDataURL().split(',')[1]
    }, split),
    'base64'
  )
  await page.context().route('**/*', (route) => {
    const request = route.request()
    if (request.url().startsWith('file:')) return route.continue()
    if (
      !request.url().startsWith('https://covers.logoscdn.com/') ||
      request.method() !== 'GET' ||
      request.headers().referer
    )
      errors.push(request.url())
    requests.push({ url: request.url(), at: Date.now() })
    if (request.url().includes('lls_missing')) return route.fulfill({ status: 404, body: '' })
    return route.fulfill({ status: 200, contentType: 'image/png', body: png })
  })
  await page.goto(new URL('../Folio-blank.html', import.meta.url).href)
  await page.locator('.welcome input[accept*=".xml"]').setInputFiles({
    name: 'Private.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from('<library>' + xml + '</library>'),
  })
  await button(page, 'Open library').waitFor()
  return { page, requests, png }
}

async function start(page) {
  await button(page, 'Open library').click()
  await button(page, 'All books').click()
  await spine(page, 'FIRST').waitFor()
}

test('inspecting a book reuses its cover for an unknown spine by default', async (t) => {
  const { page, requests } = await prepare(t)
  assert.ok(await page.getByLabel('Look up cover images').isChecked())
  await start(page)
  await spine(page, 'SECOND').hover()
  await page.waitForTimeout(550)
  await button(page, 'Select books').click()
  await button(page, 'Select page').click()
  await button(page, 'Cancel selection').click()
  await button(page, 'Settings').click()
  const automatic = page.getByLabel('Use cover colours for unknown spines')
  assert.ok(await automatic.isChecked())
  await button(page, 'Done').click()
  assert.equal(requests.length, 0)
  await spine(page, 'FIRST').click()
  await spine(page, 'FIRST').locator('.cover-strip').waitFor()
  assert.deepEqual(
    requests.map((r) => r.url),
    ['https://covers.logoscdn.com/lls_first/cover.jpg']
  )
  assert.equal(await page.locator('.preview .cover-strip').count(), 1)
  assert.equal(await page.locator('.preview .cover-strip').getAttribute('width'), '1')
  assert.equal(await page.locator('.preview .cover img').count(), 1)
  // The browser offers Save Image As only when the image receives the click.
  const preview = page.locator('.preview .cover img')
  assert.ok(await preview.evaluate((img) => {
    const { x, y, width, height } = img.getBoundingClientRect()
    return document.elementFromPoint(x + width / 2, y + height / 2) === img
  }))
  assert.equal(await spine(page, 'SECOND').locator('.cover-strip').count(), 0)
  await button(page, 'Close').click()
  await button(page, 'Overview').click()
  await spine(page, 'FIRST').locator('.cover-strip').waitFor()
  await spine(page, 'FIRST').click()
  await button(page, 'Restore illustrated spine').click()
  await button(page, 'Close').click()
  assert.equal(await page.locator('.cover-strip').count(), 0)
  assert.equal(requests.length, 1)
  await page.reload()
  await spine(page, 'FIRST').waitFor()
  assert.equal(await page.locator('.cover-strip').count(), 0)
  await button(page, 'Settings').click()
  assert.ok(await automatic.isChecked())
  assert.equal(requests.length, 1)
})

test('turning lookup off at import persists and a one-off cover can colour just that book', async (t) => {
  const { page, requests } = await prepare(t)
  await page.getByLabel('Look up cover images').uncheck()
  await start(page)
  await page.reload()
  await spine(page, 'FIRST').click()
  await button(page, 'Look up cover on Logos').waitFor()
  await page.waitForTimeout(600)
  assert.equal(requests.length, 0)
  await button(page, 'Look up cover on Logos').click()
  await page.locator('.preview .cover-strip').waitFor()
  await button(page, 'Close').click()
  assert.equal(await spine(page, 'FIRST').locator('.cover-strip').count(), 1)
  await spine(page, 'SECOND').click()
  await button(page, 'Look up cover on Logos').waitFor()
  await button(page, 'Close').click()
  await spine(page, 'FIRST').click()
  await button(page, 'Restore illustrated spine').click()
  assert.equal(await page.locator('.cover-strip').count(), 0)
  assert.equal(requests.length, 1)
})

test('an offline front cover file survives reload, respects protected spines and can be removed', async (t) => {
  const { page, requests, png } = await prepare(t)
  await page.getByLabel('Look up cover images').uncheck()
  await start(page)
  const cover = { name: 'Front.png', mimeType: 'image/png', buffer: png }
  const picker = page.locator('.cover-file input')
  const preview = page.locator('.preview .cover img')
  const openFile = () => page.locator('.cover-file summary').click()
  await spine(page, 'FIRST').click()
  await openFile()
  await picker.setInputFiles({ ...cover, buffer: Buffer.from('not an image') })
  await page.locator('.cover-file [role="alert"]').waitFor()
  await picker.setInputFiles(cover)
  await preview.waitFor()
  assert.match(await preview.getAttribute('src'), /^blob:/)
  await spine(page, 'FIRST').locator('.cover-strip').waitFor()
  await button(page, 'Close').click()
  await spine(page, 'TNTC1').click()
  await openFile()
  await picker.setInputFiles(cover)
  await preview.waitFor()
  assert.equal(await page.locator('.preview .cover-strip').count(), 0)
  await button(page, 'Close').click()
  await button(page, 'Settings').click()
  const download = page.waitForEvent('download')
  await button(page, 'Save full backup').click()
  const backup = await readBackup(new Blob([await readFile(await (await download).path())]))
  assert.deepEqual(backup.artwork, [])
  assert.deepEqual(backup.strips, [])
  await page.reload()
  await spine(page, 'FIRST').locator('.cover-strip').waitFor()
  assert.equal(await spine(page, 'TNTC1').locator('.cover-strip').count(), 0)
  await spine(page, 'FIRST').click()
  await preview.waitFor()
  assert.equal(await preview.evaluate((img) => img.naturalWidth), 80)
  await openFile()
  await button(page, 'Remove saved cover').click()
  await button(page, 'Look up cover on Logos').waitFor()
  assert.equal(await preview.count(), 0)
  assert.equal(await spine(page, 'FIRST').locator('.cover-strip').count(), 0)
  await page.reload()
  await spine(page, 'FIRST').click()
  await button(page, 'Look up cover on Logos').waitFor()
  assert.equal(await page.locator('.cover-strip').count(), 0)
  assert.deepEqual(requests, [])
})

test('turning automatic spine colours off survives reload and keeps the per-book option', async (t) => {
  const { page, requests } = await prepare(t)
  await start(page)
  await button(page, 'Settings').click()
  const automatic = page.getByLabel('Use cover colours for unknown spines')
  await automatic.uncheck()
  await button(page, 'Done').click()
  await page.reload()
  await button(page, 'Settings').click()
  assert.equal(await automatic.isChecked(), false)
  assert.equal(await page.getByLabel('Look up cover images').isChecked(), true)
  await button(page, 'Done').click()
  await spine(page, 'FIRST').click()
  await page.locator('.preview .cover img').waitFor()
  await button(page, 'Use cover colours').waitFor()
  assert.equal(await page.locator('.cover-strip').count(), 0)
  await button(page, 'Use cover colours').click()
  await spine(page, 'FIRST').locator('.cover-strip').waitFor()
  assert.equal(requests.length, 1)
})

async function measureBand(spine, start, end) {
  // Measure a colour band in a screenshot of our synthetic book. The
  // dialog blurs the shelf, so individual edges and lettering may move.
  const screenshot = await spine.screenshot({ animations: 'disabled' })
  return spine.page().evaluate(
    async ({ bytes, start, end }) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      // Stay clear of the shadows at either edge of the binding.
      const pixels = ctx.getImageData(
        canvas.width * 0.2,
        canvas.height * start,
        canvas.width * 0.6,
        canvas.height * (end - start)
      ).data
      let difference = 0
      let dark = 0
      let light = 0
      for (let i = 0; i < pixels.length; i += 4) {
        difference += pixels[i] - pixels[i + 1]
        if (pixels[i + 1] < 100) dark++
        if (pixels[i + 1] > 165) light++
      }
      return { mean: difference / (pixels.length / 4), dark, light }
    },
    { bytes: [...screenshot], start, end }
  )
}

async function spineColour(spine, band = 'upper') {
  const { mean } =
    band === 'upper' ? await measureBand(spine, 0.24, 0.46) : await measureBand(spine, 0.66, 0.88)
  return mean < -10 ? 'teal' : mean > 10 ? 'pink' : 'shadow'
}

test('lettering contrasts with pale and dark parts of one jacket in the preview and at different shelf sizes', async (t) => {
  const { page, requests } = await prepare(t, { split: true })
  await start(page)
  const book = spine(page, 'FIRST')
  async function checkInk(spine) {
    const upper = await measureBand(spine, 0.31, 0.48)
    const lower = await measureBand(spine, 0.53, 0.76)
    assert.ok(upper.light > upper.dark && upper.dark > 8, 'the pale band needs dark lettering')
    assert.ok(lower.dark > lower.light && lower.light > 8, 'the dark band needs light lettering')
  }
  await book.click()
  await page.locator('.preview .cover-strip').waitFor()
  await checkInk(page.locator('.preview .mini-spine'))
  await button(page, 'Close').click()
  await checkInk(book)
  for (let i = 0; i < 4; i++) await button(page, 'Larger spines').click()
  await checkInk(book)
  assert.equal(requests.length, 1)
})

test('automatic colours keep the bands behind the trim and centre mark, and allow precise adjustments', async (t) => {
  const { page, requests } = await prepare(t)
  await start(page)
  const book = spine(page, 'FIRST')
  await book.click()
  const preview = page.locator('.preview .mini-spine')
  await preview.locator('.cover-strip').waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await spineColour(preview), 'teal')
  assert.equal(await spineColour(preview, 'lower'), 'pink')
  assert.equal(await spineColour(book), 'teal')
  const adjust = button(page, 'Adjust colours')
  const position = page.getByRole('slider', { name: 'Spine colour position' })
  await adjust.click()
  assert.equal(await position.getAttribute('aria-valuetext'), 'Automatic colours')
  assert.equal(await position.inputValue(), '6')
  await position.press('ArrowRight')
  assert.equal(await position.inputValue(), '7')
  await position.press('Escape')
  await page.locator('.cover-status button:focus').waitFor()
  assert.ok(await adjust.evaluate((button) => button === document.activeElement))
  await adjust.press('Enter')
  assert.equal(await position.inputValue(), '6')
  await position.press('Home')
  assert.equal(await spineColour(preview), 'shadow')
  await button(page, 'Cancel').click()
  assert.equal(await spineColour(preview), 'teal')
  await adjust.click()
  await position.click({ position: { x: 55, y: 70 } })
  const middle = await position.inputValue()
  assert.ok(Number(middle) > 40 && Number(middle) < 60)
  assert.equal(await spineColour(preview), 'pink')
  assert.equal(await spineColour(book), 'teal', 'the shelf should stay unchanged during preview')
  await button(page, 'Apply colours').click()
  assert.equal(await spineColour(book), 'pink', 'applying should update the shelf')
  await button(page, 'Close').click()
  await book.click()
  await adjust.click()
  assert.equal(await position.inputValue(), middle)
  assert.equal(await spineColour(preview), 'pink', 'reopening should retain the adjusted colours')
  await button(page, 'Reset').click()
  assert.equal(await position.getAttribute('aria-valuetext'), 'Automatic colours')
  assert.equal(await spineColour(preview), 'teal', 'reset should return to automatic colours')
  assert.equal(await spineColour(preview, 'lower'), 'pink')
  await button(page, 'Apply colours').click()
  assert.equal(await spineColour(book), 'teal')
  await button(page, 'Restore illustrated spine').click()
  assert.equal(await page.locator('.cover-strip').count(), 0)
  assert.equal(await adjust.count(), 0)
  assert.equal(requests.length, 1)
})

test('a built-in spine caption follows the language selected after opening a library', async (t) => {
  const { page } = await prepare(t)
  await start(page)
  await button(page, 'Settings').click()
  await page.locator('dialog .language-picker select').selectOption('de')
  await button(page, 'Fertig').click()
  await spine(page, 'LBD').click()
  await page.locator('.preview .cover img').waitFor()
  assert.match(await page.locator('.cover-status').innerText(), /Integrierter Buchrücken für dieses Buch/)
  assert.equal(await page.locator('.cover-strip').count(), 0)
})

test('known books, recognised sets, chosen series designs and photos always win over the cover', async (t) => {
  const { page, requests, png } = await prepare(t)
  await start(page)
  const status = page.locator('.cover-status')
  for (const id of ['14.0.1', 'TNTC1', 'LBD', 'SET']) {
    const book = spine(page, id)
    const original = await book.locator('.spine-art').innerHTML()
    await book.click()
    await page.locator('.preview .cover img').waitFor()
    assert.match(
      await status.innerText(),
      ['LBD', '14.0.1'].includes(id) ? /built-in spine for this book/ : /built-in series spine/
    )
    assert.equal(await page.locator('.cover-strip').count(), 0)
    assert.equal(await button(page, 'Use cover colours').count(), 0)
    assert.equal(await button(page, 'Adjust colours').count(), 0)
    assert.equal(await book.locator('.spine-art').innerHTML(), original)
    await button(page, 'Close').click()
  }
  await spine(page, 'FIRST').click()
  await page.locator('.preview .cover-strip').waitFor()
  await page.locator('.spine-editor summary').click()
  const design = page.getByLabel('Design for Collected studies')
  await design.selectOption('navy')
  assert.equal(await page.locator('.cover-strip').count(), 0)
  assert.match(await status.innerText(), /Your series design/)
  await button(page, 'Close').click()
  await spine(page, 'SECOND').click()
  await page.locator('.preview .cover img').waitFor()
  assert.equal(await button(page, 'Use cover colours').count(), 0)
  await page.locator('.spine-editor summary').click()
  await page.getByLabel('Design for Collected studies').selectOption('auto')
  await page.locator('.preview .cover-strip').waitFor()
  await page.locator('.spine-editor input[type=file]').setInputFiles({
    name: 'Spine.png',
    mimeType: 'image/png',
    buffer: png,
  })
  await page.locator('.preview .spine-photo').waitFor()
  assert.match(await status.innerText(), /Your spine photo/)
  assert.equal(await spine(page, 'SECOND').locator('.cover-strip').count(), 0)
  assert.equal(await button(page, 'Use cover colours').count(), 0)
  await button(page, 'Close').click()
  await spine(page, 'SECOND').click()
  await page.locator('.preview .cover img').waitFor()
  assert.equal(await page.locator('.preview .spine-photo').count(), 1)
  assert.equal(requests.length, 6)
})

test('brief visits are cancelled, misses are cached and cover starts are spaced out', async (t) => {
  const { page, requests } = await prepare(t)
  await start(page)
  await spine(page, 'FIRST').click()
  await page.locator('.preview .cover img').waitFor()
  await button(page, 'Close').click()
  await spine(page, 'SECOND').click()
  await button(page, 'Close').click()
  await spine(page, 'MISSING').click()
  await page.getByText(/Cover unavailable/).waitFor()
  assert.equal(requests.length, 2)
  assert.ok(requests[1].url.endsWith('/lls_missing/cover.jpg'))
  assert.ok(requests[1].at - requests[0].at >= 1800)
  await button(page, 'Close').click()
  await spine(page, 'MISSING').click()
  await page.getByText(/Cover unavailable/).waitFor()
  assert.equal(await spine(page, 'FIRST').locator('.cover-strip').count(), 1)
  assert.equal(await spine(page, 'SECOND').locator('.cover-strip').count(), 0)
  assert.equal(await spine(page, 'MISSING').locator('.cover-strip').count(), 0)
  assert.equal(await page.locator('.preview .cover-strip').count(), 0)
  assert.equal(await button(page, 'Use cover colours').count(), 0)
  assert.equal(requests.length, 2)
})
