import assert from 'node:assert/strict'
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

async function prepare(t) {
  const page = await browser.newPage({ viewport: { width: 1320, height: 840 } })
  page.setDefaultTimeout(6500)
  const requests = []
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  // A dark trim surrounds a two-colour margin and a contrasting pink centre.
  // Fulfil every image locally, with no CORS header, just like the cover service.
  const png = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 80
      canvas.height = 120
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#e33386'
      ctx.fillRect(0, 0, 80, 120)
      ctx.fillStyle = '#1a7870'
      ctx.fillRect(0, 0, 8, 70)
      ctx.fillStyle = '#b66126'
      ctx.fillRect(0, 70, 8, 50)
      ctx.fillStyle = '#121212'
      ctx.fillRect(0, 0, 4, 120)
      return canvas.toDataURL().split(',')[1]
    }),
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

test('turning automatic spine colours off survives reload and keeps the per-book option', async (t) => {
  const { page, requests } = await prepare(t)
  await start(page)
  await button(page, 'Settings').click()
  await page.getByLabel('Use cover colours for unknown spines').uncheck()
  await button(page, 'Done').click()
  await page.reload()
  await spine(page, 'FIRST').click()
  await button(page, 'Use cover colours').waitFor()
  assert.equal(await page.locator('.cover-strip').count(), 0)
  await button(page, 'Use cover colours').click()
  await spine(page, 'FIRST').locator('.cover-strip').waitFor()
  assert.equal(requests.length, 1)
})

async function spineColour(spine) {
  // Measure the upper colour band in a screenshot of our synthetic book. The
  // dialog blurs the shelf, so individual edges and lettering may move.
  const screenshot = await spine.screenshot({ animations: 'disabled' })
  return spine.page().evaluate(
    async (bytes) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      const pixels = ctx.getImageData(0, canvas.height * 0.24, canvas.width, canvas.height * 0.26).data
      let difference = 0
      for (let i = 0; i < pixels.length; i += 4) difference += pixels[i] - pixels[i + 1]
      const mean = difference / (pixels.length / 4)
      return mean < -10 ? 'teal' : mean > 10 ? 'pink' : 'shadow'
    },
    [...screenshot]
  )
}

test('the sample skips a dark trim and can be moved without a second lookup', async (t) => {
  const { page, requests } = await prepare(t)
  await start(page)
  const book = spine(page, 'FIRST')
  await book.click()
  const preview = page.locator('.preview .mini-spine')
  await preview.locator('.cover-strip').waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await spineColour(preview), 'teal')
  assert.equal(await spineColour(book), 'teal')
  const adjust = button(page, 'Adjust colours')
  const position = page.getByRole('slider', { name: 'Spine colour position' })
  await adjust.click()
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
  assert.equal(await spineColour(preview), 'teal', 'reset should sample the inset margin again')
  await button(page, 'Apply colours').click()
  await button(page, 'Restore illustrated spine').click()
  assert.equal(await page.locator('.cover-strip').count(), 0)
  assert.equal(await adjust.count(), 0)
  assert.equal(requests.length, 1)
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
