import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { findBrowser } from '../scripts/browser.mjs'

let browser
before(async () => {
  browser = await chromium.launch({ executablePath: findBrowser(chromium.executablePath()) })
})
after(() => browser?.close())

async function library(t, size = 3) {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  const books = Array.from(
    { length: size },
    (_, i) => `<book id="LLS:TEST${i}"><title>Volume ${i}</title><author>Writer, Alex</author>
      <subjects>${i < 2 ? 'Prayer' : 'History'}</subjects></book>`
  )
  await page.goto(new URL('../Folio-blank.html', import.meta.url).href)
  await page.locator('.welcome input[accept*=".xml"]').setInputFiles({
    name: 'Example.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from('<library>' + books.join('') + '</library>'),
  })
  await page.getByRole('button', { name: 'Open library' }).click()
  await page.locator('.spine').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  return page
}

// Give the browser a paint opportunity, without waiting for the tooltip itself.
// Polling until a matching title appears would also pass with the old delay.
async function titles(page) {
  return page.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
    return Array.from(document.querySelectorAll('.tip strong'))
      .filter((el) => {
        const rect = el.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight
      })
      .map((el) => el.innerText)
  })
}

test('moving across page two shows the current title on each spine', async (t) => {
  const page = await library(t, 350)
  await page.getByRole('button', { name: /^All books/ }).click()
  const pager = page.getByLabel('Page', { exact: true }).first()
  assert.equal(await pager.locator('option').count(), 3)
  await page.getByRole('button', { name: 'Next page' }).first().click()
  assert.equal(await pager.inputValue(), '1')
  const books = page.locator('.row-books').first().locator('.spine')
  const first = books.first()
  await first.hover()
  assert.deepEqual(await titles(page), [(await first.getAttribute('aria-label')).split(' · ')[0]])
  for (const index of [1, 2, 3, 4, 5, 6, 7, 6, 5]) {
    const book = books.nth(index)
    const title = (await book.getAttribute('aria-label')).split(' · ')[0]
    await book.hover()
    assert.deepEqual(await titles(page), [title])
  }
  await page.mouse.move(10, 20)
  assert.deepEqual(await titles(page), [])
  await first.hover()
  await page.keyboard.press('Escape')
  assert.deepEqual(await titles(page), [])
})

test('the bottom of the book stays under the pointer while the artwork lifts', async (t) => {
  const page = await library(t)
  const book = page.locator('.spine').first()
  const bounds = await book.boundingBox()
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height - 4
  await page.mouse.move(x, y)
  const stable = await book.evaluate(
    async (button, { x, y }) => {
      for (let i = 0; i < 18; i++) {
        await new Promise(requestAnimationFrame)
        if (document.elementFromPoint(x, y)?.closest('.spine') !== button) return false
      }
      return true
    },
    { x, y }
  )
  assert.ok(stable, 'the book moved away from a stationary pointer')
  assert.deepEqual(await titles(page), [(await book.getAttribute('aria-label')).split(' · ')[0]])
})

test('arrow keys update the title and Escape dismisses it', async (t) => {
  const page = await library(t)
  const books = page.locator('.spine')
  await books.first().focus()
  await page.keyboard.press('ArrowRight')
  assert.deepEqual(await titles(page), [(await books.nth(1).getAttribute('aria-label')).split(' · ')[0]])
  await page.keyboard.press('Escape')
  assert.deepEqual(await titles(page), [])
})

test('a theme can start a named Study Shelf with visible spines and an independent Working Shelf', async (t) => {
  const page = await library(t)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.locator('main').getByRole('button', { name: 'New Study Shelf' }).click()
  await page.getByLabel('Start with').selectOption({ value: 'Prayer & worship' })
  assert.equal(await page.getByLabel('Shelf name').inputValue(), 'Prayer & worship')
  await page.getByLabel('Shelf name').fill('Sermon notes')
  await button('Create shelf').click()
  await page.getByRole('heading', { name: 'Sermon notes' }).waitFor()
  assert.equal(await page.locator('.spine').count(), 2)
  await page.locator('.spine').first().press('w')
  await page.getByRole('button', { name: /^Working Shelf\s*1$/ }).click()
  assert.equal(await page.locator('.spine').count(), 1)
  await button('Save as Study Shelf').click()
  await page.getByLabel('Shelf name').fill('Sunday')
  await button('Create shelf').click()
  await page.getByRole('button', { name: /^Working Shelf/ }).click()
  await button('Clear shelf').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear shelf' }).click()
  await page.getByText('Your Working Shelf is empty').waitFor()
  await button('Overview').click()
  await page.reload()
  const previews = page.locator('.study-shelves .spine-art')
  await previews.first().waitFor()
  assert.equal(await previews.count(), 3)
  assert.ok((await previews.first().boundingBox()).height > 60, 'miniature spines should fill their bindings')
  assert.equal(await page.getByRole('heading', { name: 'Library sections' }).count(), 1)
  await page.locator('.study-shelves').getByText('Sunday').click()
  assert.equal(await page.locator('.spine').count(), 1)
})

test('a legacy JSON backup and bookmark still open saved books under the new labels', async (t) => {
  const page = await library(t)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('Settings').click()
  await page.locator('dialog input[accept*=".json"]').setInputFiles({
    name: 'Folio-rooms-2026-12-20.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      format: 'folio-rooms-v1',
      desk: ['LLS:TEST2'],
      projects: [{ name: 'Old study', desc: 'Saved project', ids: ['LLS:TEST1'], color: '#426857' }],
    })),
  })
  await button('Merge backup').click()
  await button('Done').click()
  await page.goto(new URL('../Folio-blank.html#desk/all', import.meta.url).href)
  await page.reload()
  await page.getByRole('heading', { name: 'Working Shelf' }).waitFor()
  assert.equal(await page.locator('.spine').getAttribute('data-book'), 'LLS:TEST2')
  assert.match(page.url(), /#working-shelf\/all$/)
  await page.getByRole('button', { name: /^Old study/ }).click()
  assert.equal(await page.locator('.spine').getAttribute('data-book'), 'LLS:TEST1')
  await page.locator('.spine').first().press('s')
  await page.getByRole('dialog', { name: 'Add to a Study Shelf' }).waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), /\b(rooms?|desk)\b/i)
})
