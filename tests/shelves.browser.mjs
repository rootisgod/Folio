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
  const books = Array.from(
    { length: size },
    (_, i) => `<book id="LLS:TEST${i}"><title>Volume ${i}</title><author>Writer, Alex</author>
      <subjects>${i < 2 ? 'Prayer' : 'History'}</subjects></book>`
  )
  return openXML(t, '<library>' + books.join('') + '</library>')
}

async function openXML(t, xml) {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.goto(new URL('../Folio-blank.html', import.meta.url).href)
  await page.locator('.welcome input[accept*=".xml"]').setInputFiles({
    name: 'Example.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(xml),
  })
  await page.getByRole('button', { name: 'Open library' }).click()
  await page.locator('.spine').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  return page
}

const sampleRows = [
  [
    'Resource ID',
    'Title',
    'Resource Type',
    'Publication Date',
    'Electronic Publication Date',
    'Authors',
    'Edition',
    'Community Rating',
    'Community Tags',
    'Last Updated',
  ],
  [
    'LLS:OLD',
    'Genesis',
    'Bible Commentary',
    '1873',
    '2016',
    'Banks, Jean',
    'Logos Research',
    '3.6',
    'commentarypastoral',
    '2020-03-21',
  ],
  [
    'LLS:NEW',
    'Genesis for today',
    'Bible Commentary',
    '2019',
    '2020',
    'Cole, Tim',
    'Logos Reader',
    '4.3',
    'commentaryscholarly',
    '2026-11-27',
  ],
  [
    'LLS:LIFE',
    'Memoirs',
    'Autobiography',
    '1899',
    '2004',
    'Banks, Jean',
    'Logos Reader',
    '4.1',
    'biography',
    '2026-12-14',
  ],
  [
    'LLS:MAP',
    'An illustrated atlas',
    'Atlas',
    '1992',
    '2000',
    'Finch, Ellis',
    'Logos Research',
    '',
    'maps',
    '2009-03-02',
  ],
]
const workbook =
  '<Workbook><Worksheet><Table>' +
  sampleRows
    .map((row) => '<Row>' + row.map((value) => '<Cell><Data>' + value + '</Data></Cell>').join('') + '</Row>')
    .join('') +
  '</Table></Worksheet></Workbook>'

test('Discover pairs survive filtering, linking and saving only the matching books', async (t) => {
  const page = await openXML(t, workbook)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.setViewportSize({ width: 940, height: 580 })
  await button('Discover').click()
  await button('All discoveries').click()
  const menu = page.locator('.discovery-menu')
  const box = await menu.boundingBox()
  assert.ok(box.y >= 0 && box.y + box.height <= 580)
  const field = menu.getByRole('textbox', { name: 'Find a discovery' })
  await field.fill('century apart')
  await field.press('Enter')
  const pair = page.locator('.labelled-set')
  await pair.waitFor()
  assert.match(await pair.locator('.plaque').textContent(), /Genesis .*1873 .*2019/)
  await pair.locator('.spine').first().focus()
  await page.keyboard.press('ArrowRight')
  assert.deepEqual(await titles(page), ['Genesis for today'])
  await button('Filters').click()
  await button('Edition').click()
  await page.getByRole('button', { name: /^Logos Reader/ }).click()
  assert.equal(await pair.locator('.spine').count(), 1)
  await pair.locator('.spine').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Also on Genesis.*1873/ }).click()
  await dialog.getByRole('heading', { name: 'Genesis', exact: true }).waitFor()
  await dialog.getByText('2016', { exact: true }).waitFor()
  await dialog.getByRole('button', { name: /Also on Genesis.*2019/ }).click()
  await dialog.getByRole('heading', { name: 'Genesis for today' }).waitFor()
  await button('Close').click()
  await button('Add 1 to Study Shelf').click()
  await dialog.getByRole('button', { name: 'New Study Shelf' }).click()
  assert.equal(await page.getByLabel('Shelf name').inputValue(), 'A century apart')
  await button('Create shelf').click()
  await page.getByRole('heading', { level: 1, name: 'A century apart' }).waitFor()
  assert.equal(await page.locator('.spine').getAttribute('data-book'), 'LLS:NEW')
})

test('Discover changes the mix, preserves it on Back and explains an author connection', async (t) => {
  const page = await openXML(t, workbook)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('Discover').click()
  const visible = () => page.locator('.group-heading h2').allTextContents()
  const first = await visible()
  assert.equal(first.length, 5)
  await button('Shuffle').click()
  const shuffled = await visible()
  assert.notDeepEqual(first, shuffled)
  await button('All discoveries').click()
  const search = page.getByRole('textbox', { name: 'Find a discovery' })
  await search.fill('beyond')
  await search.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { level: 1, name: 'Beyond the commentary' }).waitFor()
  const book = page.locator('.spine')
  await book.hover()
  await page
    .locator('.tip small')
    .getByText(/Jean Banks/)
    .waitFor()
  await book.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Commentary by Jean Banks/ }).click()
  await dialog.getByRole('heading', { name: 'Genesis', exact: true }).waitFor()
  await button('Close').click()
  await page.goBack()
  await page.locator('.group-heading').first().waitFor()
  assert.deepEqual(await visible(), shuffled)
  await button('All discoveries').click()
  await search.fill('carbon paper')
  await page.getByText('No matches', { exact: true }).waitFor()
  await search.press('Escape')
  assert.ok(await button('All discoveries').evaluate((el) => el === document.activeElement))
})

test('a course stays together, with format tabs and direct links between its resources', async (t) => {
  const page = await openXML(
    t,
    `<library>
    <book id="LLS:VIDEO"><title>NT201 Romans (Videos)</title><type>Courseware Media Collection</type></book>
    <book id="LLS:NOTES"><title>NT201 Romans (Activities)</title><type>Courseware Textbook</type></book>
    <book id="LLS:MAIN"><title>NT201 Romans</title><type>Courseware Textbook</type></book>
    <book id="LLS:AUDIO"><title>NT201 Romans (Audio)</title><type>Courseware Media Collection</type></book>
  </library>`
  )
  await page.getByRole('button', { name: 'Discover', exact: true }).click()
  await page.getByRole('button', { name: 'All discoveries' }).click()
  await page.locator('.discovery-menu').getByText('Course materials', { exact: true }).click()
  const course = page.locator('.labelled-set')
  await course.waitFor()
  assert.equal(await course.locator('.plaque').textContent(), 'NT201')
  assert.deepEqual(
    await course.locator('.course-tab').evaluateAll((tabs) => tabs.map((tab) => tab.dataset.part)),
    ['Textbook', 'Activities', 'Videos', 'Audio']
  )
  await course.locator('.spine').first().click()
  const dialog = page.getByRole('dialog')
  for (const part of ['Videos', 'Audio', 'Textbook']) {
    await dialog.getByRole('button', { name: part, exact: true }).click()
    const name = 'NT201 Romans' + (part === 'Textbook' ? '' : ' (' + part + ')')
    await dialog.getByRole('heading', { name, exact: true }).waitFor()
  }
})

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

test('Browse by opens from the keyboard and remembers the active view', async (t) => {
  const page = await library(t)
  const nav = page.getByRole('navigation', { name: 'Library' })
  const button = (name) => nav.getByRole('button', { name, exact: true })
  const browse = button('Browse by')
  const choices = nav.getByRole('group', { name: 'Browse by' })
  assert.equal(await button('Overview').getAttribute('aria-current'), 'page')
  await browse.press('ArrowRight')
  assert.equal(await browse.getAttribute('aria-expanded'), 'true')
  assert.deepEqual(await choices.getByRole('button').allTextContents(), [
    'Bible books',
    'Topics',
    'Themes',
    'Book types',
    'Series',
    'Authors',
    'Library map',
  ])
  const focused = () => nav.locator('button:focus').innerText()
  assert.equal(await focused(), 'Bible books')
  await page.keyboard.press('ArrowUp')
  assert.equal(await focused(), 'Library map')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  assert.equal(await focused(), 'Themes')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { level: 1, name: 'Themes' }).waitFor()
  assert.equal(await browse.getAttribute('aria-expanded'), 'false')
  assert.equal(await browse.getAttribute('aria-current'), 'true')
  await browse.press('Enter')
  assert.equal(await focused(), 'Themes')
  assert.equal(await button('Themes').getAttribute('aria-current'), 'page')
  await page.keyboard.press('Escape')
  assert.ok(await browse.evaluate((el) => el === document.activeElement))
  assert.equal(await choices.count(), 0)
  await browse.press('Enter')
  await page.goBack()
  await page.getByRole('heading', { level: 1, name: 'My library' }).waitFor()
  assert.equal(await choices.count(), 0)
  assert.equal(await button('Overview').getAttribute('aria-current'), 'page')
})

test('a short sidebar keeps sections, search and footer actions reachable', async (t) => {
  const page = await library(t)
  await page.setViewportSize({ width: 1024, height: 600 })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const sections = button('Library sections')
  const choices = page.getByRole('group', { name: 'Library sections' })
  await sections.click()
  assert.equal(await choices.getByRole('button').count(), 9)
  const panel = await choices.boundingBox()
  assert.ok(panel.y >= 0 && panel.y + panel.height <= 600)
  await choices.getByRole('button', { name: /^Biblical Studies/ }).click()
  await page.getByRole('heading', { level: 1, name: 'Biblical Studies' }).waitFor()
  assert.equal(await sections.getAttribute('aria-current'), 'true')
  await sections.click()
  await button('Browse by').click()
  assert.equal(await choices.count(), 0)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('textbox', { name: 'Search entire library' })
  assert.ok(await search.evaluate((el) => el === document.activeElement))
  assert.equal(await button('Browse by').getAttribute('aria-expanded'), 'false')
  await search.fill('Volume 2')
  await sections.click()
  await page.keyboard.press('Escape')
  assert.equal(await search.inputValue(), 'Volume 2')
  await button('Hide sidebar').click()
  assert.equal(await sections.count(), 0)
  await button('Show sidebar').click()
  for (const action of ['Settings', 'Import library']) {
    await button(action).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor()
    await dialog.getByRole('button', { name: 'Close' }).click()
  }
})

test('a hand-picked Study Shelf keeps books across pages, searches, review and cancellation', async (t) => {
  const page = await library(t, 350)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const books = page.locator('.shelves .spine')
  const selected = page.locator('.shelves .spine[aria-pressed=true]')
  const dialog = page.getByRole('dialog')
  await button('All books').click()
  await button('Select books').click()
  await books.nth(1).click()
  await books.nth(4).click({ modifiers: ['Shift'] })
  assert.equal(await selected.count(), 4)
  await books.nth(2).click()
  const expected = await selected.evaluateAll((items) => items.map((b) => b.dataset.book))
  assert.equal(expected.length, 3)
  await button('Next page').first().click()
  await books.nth(3).click()
  expected.push(await books.nth(3).getAttribute('data-book'))
  await page.getByLabel('Search entire library').fill('Volume 349')
  await books.first().click()
  await button('Review selection').click()
  assert.equal(await dialog.locator('.choices button').count(), 5)
  await dialog.locator('.choices button').last().click()
  await button('Done').click()
  await page.getByText('4 selected', { exact: true }).waitFor()
  await button('Add to shelf').click()
  await dialog.getByRole('button', { name: 'New Study Shelf' }).click()
  await button('Cancel').click()
  await button('Close').click()
  assert.equal(await button('Select books').getAttribute('aria-pressed'), 'true')
  await button('Add to shelf').click()
  await dialog.getByRole('button', { name: 'New Study Shelf' }).click()
  await page.getByLabel('Shelf name').fill('Hand picked')
  await button('Create shelf').click()
  await page.getByRole('heading', { name: 'Hand picked', level: 1 }).waitFor()
  assert.equal(await button('Select books').getAttribute('aria-pressed'), 'false')
  await page.reload()
  await books.first().waitFor()
  assert.deepEqual(await books.evaluateAll((items) => items.map((b) => b.dataset.book)), expected)
})

test('selection shortcuts add a batch to the Working Shelf and leave normal Shift-click intact', async (t) => {
  const page = await library(t, 6)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const books = page.locator('.shelves .spine')
  await button('All books').click()
  await books.first().press('w')
  await books.first().click({ modifiers: ['Control'] })
  await books.nth(1).press('Space')
  await books.nth(3).press('Shift+Space')
  await books.nth(2).press('Enter')
  await page.getByText('3 selected', { exact: true }).waitFor()
  await books.nth(2).press('s')
  const working = page.getByRole('dialog').getByRole('button', { name: /Working Shelf/ })
  assert.match(await working.innerText(), /Add 2/)
  await page.keyboard.press('Escape')
  await books.nth(2).press('w')
  assert.equal(await page.locator('.ribbon').count(), 3)
  await button('Select books').click()
  await books.first().press('w')
  assert.equal(await page.locator('.ribbon').count(), 3)
  await books.first().press('Space')
  await button('Add to shelf').click()
  assert.ok(await working.isDisabled())
  await button('Close').click()
  await books.first().press('Escape')
  assert.equal(await button('Select books').getAttribute('aria-pressed'), 'false')
  await books.first().click()
  await button('Close').click()
  await page.evaluate(() => {
    window.open = (url) => {
      window.quickOpen = url
    }
  })
  await books.first().click({ modifiers: ['Shift'] })
  assert.match(await page.evaluate(() => window.quickOpen), /^https:\/\/app\.logos\.com\//)
  await page.reload()
  await page.locator('.desk-btn').click()
  assert.equal(await books.count(), 3)
})

test('dragging selected spines adds only missing books to a Study Shelf and keeps the source intact', async (t) => {
  const page = await library(t, 5)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.locator('main').getByRole('button', { name: 'New Study Shelf' }).click()
  await page.getByLabel('Start with').selectOption('Prayer & worship')
  await button('Create shelf').click()
  await button('All books').click()
  const project = page.locator('.shelf-link').filter({ hasText: 'Prayer & worship' })
  const books = page.locator('.shelves .spine')
  await books.nth(1).click({ modifiers: ['Meta'] })
  await books.nth(3).click({ modifiers: ['Shift'] })
  await books.nth(2).dragTo(project)
  await page.getByText('Added 2 books to “Prayer & worship”').waitFor()
  assert.equal(await books.count(), 5)
  assert.equal(await button('Select books').getAttribute('aria-pressed'), 'false')
  await project.click()
  assert.equal(await books.count(), 4)
  await page
    .locator('.desk-book')
    .first()
    .click({ modifiers: ['Control'] })
  await page.locator('.desk-book').nth(1).click()
  assert.equal(await page.locator('.spine[aria-pressed=true]').count(), 2)
  await books.first().dragTo(page.locator('.desk-btn'))
  assert.equal(await page.locator('.ribbon').count(), 2)
  assert.equal(await books.count(), 4)
})

test('Select page respects pagination and highlighted search matches', async (t) => {
  const page = await library(t, 350)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const books = page.locator('.shelves .spine')
  await button('All books').click()
  await button('Select books').click()
  const firstPage = await books.count()
  assert.ok(firstPage > 0 && firstPage < 350)
  await page.keyboard.press('Control+a')
  await page.getByText(firstPage + ' selected', { exact: true }).waitFor()
  await button('Next page').first().click()
  await books.first().click()
  await page.getByText(firstPage + 1 + ' selected', { exact: true }).waitFor()
  await button('Clear').click()
  const search = page.getByLabel('Search entire library')
  await search.fill('Volume 349')
  await search.press('Control+a')
  assert.ok(await button('Add to shelf').isDisabled())
  await button('On original shelves').click()
  assert.ok((await books.count()) > 1)
  await button('Select page matches').click()
  assert.equal(await page.locator('.spine[aria-pressed=true]').count(), 1)
  assert.equal(await page.locator('.spine.found').getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Escape')
  assert.equal(await search.inputValue(), 'Volume 349')
  assert.equal(await page.locator('.selection-bar').count(), 0)
})

test('searching a long selection lets the reader exclude a title without losing hidden books', async (t) => {
  const page = await library(t, 90)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('All books').click()
  await button('Select books').click()
  await button('Select page').click()
  await button('Review selection').click()
  const choices = page.locator('.choices [aria-pressed]')
  await button('Show more').click()
  assert.equal(await choices.count(), 90)
  const find = page.getByLabel('Find in selection')
  await find.fill('Volume 89')
  await choices.click()
  assert.equal(await choices.getAttribute('aria-pressed'), 'false')
  await find.fill('absent')
  assert.equal(await choices.count(), 0)
  await button('Done').click()
  assert.equal(await page.locator('.review-picks').innerText(), '89 selected')
  await page.locator('.sidebar').getByRole('button', { name: 'New Study Shelf' }).click()
  await page.getByLabel('Shelf name').fill('Review list')
  await button('Create shelf').click()
  await page.getByRole('heading', { level: 1, name: 'Review list' }).waitFor()
  assert.equal(await page.locator('.shelves .spine').count(), 89)
  assert.equal(await page.locator('.spine[data-book="LLS:TEST89"]').count(), 0)
})

test('a resized page does not extend a range from a book that changed position', async (t) => {
  const page = await library(t, 180)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('All books').click()
  await button('Select books').click()
  await button('Select page').click()
  await button('Next page').first().click()
  await button('Select page').click()
  await button('Add to shelf').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Working Shelf/ })
    .click()
  await page.locator('.desk-btn').click()
  await button('Next page').first().click()
  const list = page.locator('.desk-book')
  const first = await list.first().getAttribute('data-book')
  await list.first().click({ modifiers: ['Control'] })
  await page.setViewportSize({ width: 1090, height: 700 })
  await page.waitForFunction((id) => document.querySelector('.desk-book')?.dataset.book !== id, first)
  assert.equal(await page.locator('.desk-book[aria-pressed=true]').count(), 1)
  await list.nth(2).click({ modifiers: ['Shift'] })
  assert.equal(await page.locator('.review-picks').innerText(), '2 selected')
})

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

async function checkPointer(page, target, x, y) {
  await page.mouse.move(x, y)
  const stable = await target.evaluate(
    async (button, { x, y }) => {
      for (let i = 0; i < 18; i++) {
        await new Promise(requestAnimationFrame)
        if (!button.contains(document.elementFromPoint(x, y))) return false
      }
      return true
    },
    { x, y }
  )
  assert.ok(stable, 'the book moved away from a stationary pointer')
}

test('the edge of a menu book stays clickable as it slides out', async (t) => {
  const page = await library(t)
  const target = page.getByRole('button', { name: 'Discover', exact: true })
  const { x, y, height } = await target.boundingBox()
  await checkPointer(page, target, x + 1, y + height / 2)
  await page.mouse.click(x + 1, y + height / 2)
  await page.getByRole('heading', { level: 1, name: 'Discover' }).waitFor()
})

test('the bottom of the book stays under the pointer while the artwork lifts', async (t) => {
  const page = await library(t)
  const book = page.locator('.spine').first()
  const { x, y, width, height } = await book.boundingBox()
  await checkPointer(page, book, x + width / 2, y + height - 4)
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
    buffer: Buffer.from(
      JSON.stringify({
        format: 'folio-rooms-v1',
        desk: ['LLS:TEST2'],
        projects: [{ name: 'Old study', desc: 'Saved project', ids: ['LLS:TEST1'], color: '#426857' }],
      })
    ),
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
