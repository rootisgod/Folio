import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { findBrowser } from '../scripts/browser.mjs'

let browser
before(async () => {
  browser = await chromium.launch({ executablePath: findBrowser(chromium.executablePath()) })
})
after(() => browser?.close())

const url = new URL('../Folio-blank.html', import.meta.url).href
const button = (page, name) => page.getByRole('button', { name, exact: true })
const heading = (page, name) => page.getByRole('heading', { name, exact: true, level: 1 }).waitFor()
const ids = (page) =>
  page.locator('.shelves .spine').evaluateAll((books) => books.map((b) => b.dataset.book).sort())
const shelf = (page, name) => page.locator('.shelf-link').filter({ hasText: name })
const xml = (books) =>
  '<library>' +
  books
    .map(
      ([id, title, type, subjects]) =>
        '<book id="LLS:' +
        id +
        '"><title>' +
        title +
        '</title><type>' +
        (type || 'Bible Commentary') +
        '</type><author>Reader, Sam</author><series>Collected studies</series><subjects>' +
        (subjects || '') +
        '</subjects></book>'
    )
    .join('') +
  '</library>'
const books = [
  ['FIRST', 'Romans'],
  ['SECOND', 'Letters of Paul', '', 'Bible. N.T. Romans; Bible. N.T. Galatians'],
  ['THIRD', 'Prayer in Romans', 'Devotional'],
  ['FOURTH', 'Genesis'],
  ['FIFTH', 'The whole Bible'],
]
const updated = [
  ['FIRST', 'A study of John'],
  ...books.slice(1),
  ['LATEST', 'Reading Romans'],
  ['ANOTHER', 'Romans for beginners'],
]

async function blank(t) {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } })
  const errors = []
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  page.setDefaultTimeout(7000)
  await page.goto(url)
  await page.locator('.welcome').waitFor()
  return page
}

async function importBooks(page, records, replace = false) {
  if (replace) await button(page, 'Import library').click()
  await page.locator('input[accept*=".xml"]').setInputFiles({
    name: 'Library.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(xml(records)),
  })
  await button(page, replace ? 'Replace library' : 'Open library').click()
  await heading(page, 'My library')
  await page.locator('dialog').waitFor({ state: 'detached' })
}

const sheet = (rows) => `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Books"><Table>
    <Row><Cell><Data>Resource ID</Data></Cell><Cell><Data>Title</Data></Cell>
      <Cell><Data>Logos Title</Data></Cell><Cell><Data>Abbreviated Title</Data></Cell></Row>
    ${rows}
  </Table></Worksheet></Workbook>`

async function reviewXML(page, contents) {
  await page.locator('input[accept*=".xml"]').setInputFiles({
    name: 'Library.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(contents),
  })
  const form = page.locator('.welcome, dialog[aria-label="Import library"]')
  await form.locator('.delta, [role="alert"]').first().waitFor()
  return form
}

test('a single incomplete spreadsheet row cannot block the rest of a Logos export', async (t) => {
  const page = await blank(t)
  const review = await reviewXML(page, sheet(`
    <Row><Cell><Data>LLS:ONE</Data></Cell><Cell><Data>First title</Data></Cell></Row>
    <Row><Cell><Data>LLS:NO_TITLE</Data></Cell></Row>
    <Row ss:Index="8"><Cell ss:Index="2"><Data>Missing identifier</Data></Cell></Row>
    <Row><Cell><Data>not an id</Data></Cell><Cell><Data>Unknown identifier</Data></Cell></Row>
    <Row/>
    <Row><Cell><Data>Resource ID</Data></Cell><Cell><Data>Title</Data></Cell>
      <Cell><Data>Logos Title</Data></Cell><Cell><Data>Abbreviated Title</Data></Cell></Row>
    <Row><Cell><Data>LLS:TWO</Data></Cell><Cell ss:Index="3"><Data>Original title</Data></Cell></Row>
    <Row><Cell><Data>LLS:THREE</Data></Cell><Cell ss:Index="4"><Data>Short title</Data></Cell></Row>
    <Row><Cell><Data>LLS:ONE</Data></Cell><Cell><Data>Updated title</Data></Cell></Row>
  `))
  assert.deepEqual(await review.getByRole('alert').allTextContents(), [])
  assert.match(await review.innerText(), /3 resources ready to import/)
  assert.match(await review.innerText(), /1 duplicate ID merged/)
  await review.getByText(/3 rows will be skipped/).click()
  const issues = await review.getByRole('list', { name: 'Skipped rows' }).innerText()
  assert.match(issues, /Books, row 3.*Missing title.*LLS:NO_TITLE/)
  assert.match(issues, /Books, row 8.*Missing resource ID.*Missing identifier/)
  assert.match(issues, /Books, row 9.*Unrecognised resource ID.*Unknown identifier/)
  await button(page, 'Open library').click()
  await heading(page, 'My library')
  await page.reload()
  await button(page, 'All books').click()
  assert.deepEqual(await ids(page), ['LLS:ONE', 'LLS:THREE', 'LLS:TWO'])
  for (const title of ['Updated title', 'Original title', 'Short title'])
    assert.ok(await button(page, title).isVisible(), title)
  await button(page, 'Import library').click()
  const corrected = await reviewXML(page, sheet(`
    <Row><Cell><Data>LLS:ONE</Data></Cell><Cell><Data>Updated title</Data></Cell></Row>
    <Row><Cell><Data>LLS:TWO</Data></Cell><Cell><Data>Original title</Data></Cell></Row>
    <Row><Cell><Data>LLS:THREE</Data></Cell><Cell ss:Index="4"><Data>Short title</Data></Cell></Row>
    <Row><Cell><Data>LLS:NO_TITLE</Data></Cell><Cell><Data>Recovered book</Data></Cell></Row>
  `))
  assert.equal(await corrected.locator('details').count(), 0)
  assert.equal(await corrected.locator('.delta strong').first().innerText(), '1')
  await button(page, 'Replace library').click()
  await button(page, '1 new arrival').click()
  assert.deepEqual(await ids(page), ['LLS:NO_TITLE'])
})

async function openCommentaries(page) {
  await button(page, 'Library sections').click()
  const menu = page.getByRole('group', { name: 'Library sections' })
  await menu.getByRole('button', { name: /^Commentaries/ }).click()
  await heading(page, 'Commentaries')
}

function worksheet(headers, ...rows) {
  const cells = (row) => row.map((v) => '<Cell><Data>' + v + '</Data></Cell>').join('')
  return '<Worksheet><Table>' + [headers, ...rows].map((row) => '<Row>' + cells(row) + '</Row>').join('') +
    '</Table></Worksheet>'
}

test('Logos timelines and unprefixed resources keep their IDs and links after reload', async (t) => {
  const page = await blank(t)
  const resources = [
    ['{0AF5CA4B-7D90-40FC-B93A-53E7A2CF93CC}', 'Church History Timeline'],
    ['LXXSESB', 'Septuagint'],
    ['OPENTEXTGRAPH', 'OpenText graph'],
    ['CSGNT', 'Cascadia Syntax Graphs'],
    ['CSGNTSBL', 'Cascadia Syntax Graphs of the New Testament: SBL Edition'],
    ['afsyntaxgraphs', 'The Hebrew Bible: Andersen–Forbes Phrase Marker Analysis'],
    ['LEXHAMSGNTGRAPHSBL', 'The Lexham Syntactic Greek New Testament, SBL Edition: Sentence Analysis'],
  ]
  const rows = [...resources, ['DB:SYNTAX-CSGNTSBL', 'Cascadia dataset'], ['LLS:ONE', 'Romans']]
  const workbook = '<Workbook>' + worksheet(['Resource ID', 'Title'], ...rows) + '</Workbook>'
  const review = await reviewXML(page, workbook)
  assert.match(await review.innerText(), /9 resources ready to import/)
  assert.equal(await review.locator('details').count(), 0)
  await button(page, 'Open library').click()
  await heading(page, 'My library')
  await page.reload()
  await button(page, 'All books').click()
  assert.deepEqual(await ids(page), rows.map(([id]) => id).sort())
  for (const [id] of resources) {
    await page.locator('.spine[data-book="' + id + '"]').click()
    const link = (name) => page.getByRole('link', { name, exact: true }).getAttribute('href')
    assert.equal(await link('Logos web'), 'https://app.logos.com/books/' + encodeURIComponent(id))
    assert.equal(await link('Open in Logos'), 'logosres:' + id.toLowerCase())
    await button(page, 'Close').click()
  }
})

test('German resource types appear in Commentaries after reloading a saved library', async (t) => {
  const page = await blank(t)
  await importBooks(page, [
    ['FIRST', 'Auslegung', 'Kommentar'],
    ['SECOND', 'John', 'Bibelkommentar'],
    ['THIRD', 'Einführung in den Bibelkommentar', 'Monographie'],
  ])
  await page.reload()
  await button(page, 'All books').click()
  assert.deepEqual(await ids(page), ['LLS:FIRST', 'LLS:SECOND', 'LLS:THIRD'])
  await openCommentaries(page)
  assert.match(await page.locator('.heading .title-block').innerText(), /2 resources/)
  await page.getByLabel('View by').selectOption('all')
  assert.deepEqual(await ids(page), ['LLS:FIRST', 'LLS:SECOND'])
  await page.locator('.spine[data-book="LLS:FIRST"]').click()
  assert.equal(await page.locator('dialog .eyebrow').first().textContent(), 'Kommentar')
})

test('German spreadsheet headings work with German or English resource types on import and replacement', async (t) => {
  const page = await blank(t)
  const records = [
    ['LLS:ONE', 'John', 'Bible Commentary', 'Reihe A'],
    ['LLS:TWO', 'Der Römerbrief', 'Bibelkommentar', 'Reihe B'],
    ['LLS:THREE', 'Kommentar', 'Monographie', 'Reihe A'],
  ]
  const workbook = (headers) => '<Workbook>' + worksheet(headers, ...records) + '</Workbook>'
  await reviewXML(page, workbook(['Resource ID', 'Title', 'Typ', 'Series']))
  await button(page, 'Open library').click()
  await openCommentaries(page)
  assert.match(await page.locator('.heading .title-block').innerText(), /2 resources/)
  await button(page, 'Import library').click()
  const review = await reviewXML(page, workbook(['Ressourcen-ID', 'Titel', 'Ressourcentyp', 'Reihe']))
  assert.deepEqual(await review.getByRole('alert').allTextContents(), [])
  assert.deepEqual(await review.locator('.delta strong').allInnerTexts(), ['0', '0', '0'])
  await button(page, 'Replace library').click()
  await heading(page, 'My library')
  await openCommentaries(page)
  assert.match(await page.locator('.heading .title-block').innerText(), /2 groups/)
  await page.getByLabel('View by').selectOption('all')
  assert.deepEqual(await ids(page), ['LLS:ONE', 'LLS:TWO'])
  await button(page, 'Overview').click()
  await button(page, 'Library map').click()
  await button(page, 'Romans · 1 commentary').click()
  assert.deepEqual(await ids(page), ['LLS:TWO'])
})

test('a multilingual workbook can mix languages across worksheets', async (t) => {
  const page = await blank(t)
  const review = await reviewXML(page,
    '<Workbook>' +
      worksheet(['ID del recurso', 'Título', 'Tipo de recurso'], ['LLS:ES', 'Romanos', 'Comentario bíblico']) +
      worksheet(['Resource ID', 'Titre', 'Type'], ['LLS:FR', 'Romains', 'Commentaire biblique']) +
      worksheet(['자료 ID', '제목', '유형'], ['LLS:KO', '로마서', '성경 주석']) +
      worksheet(['资源 ID', '标题', '资源类型'], ['LLS:ZH', '罗马书', '圣经注释']) +
    '</Workbook>'
  )
  assert.match(await review.innerText(), /4 resources ready to import/)
  await button(page, 'Open library').click()
  await openCommentaries(page)
  await page.getByLabel('View by').selectOption('all')
  assert.deepEqual(await ids(page), ['LLS:ES', 'LLS:FR', 'LLS:KO', 'LLS:ZH'])
})

test('failed and cancelled XML replacements leave the saved catalogue and Working Shelf intact', async (t) => {
  const page = await blank(t)
  await importBooks(page, books.slice(0, 2))
  await page.locator('.spine[data-book="LLS:FIRST"]').first().press('w')
  await button(page, 'Import library').click()
  const bad = sheet('<Row><Cell><Data>LLS:BAD</Data></Cell></Row>')
  for (const [input, message] of [
    [bad, /No resources could be imported.*Books, row 2.*Missing title/i],
    ['<library><book></library>', /invalid XML/],
    ['<!DOCTYPE library><library/>', /external entities/],
    [sheet(''), /Resource ID and Title/],
  ]) {
    const review = await reviewXML(page, input)
    assert.match(await review.getByRole('alert').innerText(), message)
    assert.equal(await button(page, 'Replace library').count(), 0)
  }
  const partial =
    '<library><book id="LLS:FIRST"><title>Romans</title></book>' +
    '<book id="bad id"><title>Letters of Paul</title></book><book id="LLS:FIRST"/></library>'
  const review = await reviewXML(page, partial)
  await review.getByText(/2 rows will be skipped/).click()
  const issues = await review.getByRole('list', { name: 'Skipped rows' }).innerText()
  assert.match(issues, /Record 2.*Unrecognised resource ID/)
  assert.match(issues, /Record 3.*Missing title.*LLS:FIRST/)
  assert.equal(await review.locator('.delta strong').last().innerText(), '1')
  await button(page, 'Choose another file').click()
  await button(page, 'Close').click()
  await page.reload()
  await button(page, 'All books').click()
  assert.deepEqual(await ids(page), ['LLS:FIRST', 'LLS:SECOND'])
  await page.getByRole('button', { name: /^Working Shelf\s*1$/ }).waitFor()
})

test('appearance follows the system until overridden, survives import and reload, and leaves books alone', async (t) => {
  const page = await blank(t)
  const expectTheme = (scheme) =>
    page.waitForFunction((value) => getComputedStyle(document.documentElement).colorScheme === value, scheme)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expectTheme('dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expectTheme('light')
  await button(page, 'Switch to dark mode').press('Enter')
  await expectTheme('dark')
  await importBooks(page, books)
  await page.reload()
  await heading(page, 'My library')
  await expectTheme('dark')
  // Exclude the rounded corners of the shelf, which show the page background.
  const spines = page.locator('.hero-rack .row-books')
  await page.mouse.move(0, 0)
  const artwork = await spines.screenshot({ animations: 'disabled' })
  await button(page, 'Switch to light mode').click()
  await expectTheme('light')
  assert.ok(artwork.equals(await spines.screenshot({ animations: 'disabled' })), 'Keep the same spine pixels')
  await page.emulateMedia({ colorScheme: 'dark' })
  await button(page, 'Settings').click()
  const appearance = page.getByRole('combobox', { name: 'Appearance' })
  assert.equal(await appearance.inputValue(), 'light')
  await expectTheme('light')
  await appearance.selectOption('system')
  await expectTheme('dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expectTheme('light')
  await button(page, 'Done').click()
  await page.reload()
  await heading(page, 'My library')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expectTheme('dark')
})

test('the guide works in dark mode before import and prints on light paper in both editions', async (t) => {
  const page = await blank(t)
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await button(page, 'Switch to dark mode').click()
  await button(page, 'Explore the spine guide before importing').click()
  for (const standalone of [false, true]) {
    if (standalone) {
      await page.goto(new URL('../Spine-Guide.html', import.meta.url).href)
      await button(page, 'Switch to dark mode').click()
      await page.reload()
    }
    await button(page, 'Switch to light mode').waitFor()
    const card = page.locator('.sg-card').first()
    const background = () => card.evaluate((el) => getComputedStyle(el).backgroundColor)
    const dark = await background()
    await page.emulateMedia({ media: 'print' })
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light')
    assert.notEqual(await background(), dark)
    await page.emulateMedia({ media: 'screen' })
    assert.equal(await background(), dark)
  }
})

test('sample visitors can explore, change shelves and exit without saving demo data or launching Logos', async (t) => {
  const page = await blank(t)
  await page.setViewportSize({ width: 940, height: 640 })
  await page.emulateMedia({ colorScheme: 'light' })
  await button(page, 'Switch to dark mode').click()
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  await button(page, 'Explore sample library').click()
  await heading(page, 'Sample library')
  await button(page, 'Switch to light mode').click()
  assert.equal(await page.locator('input[type=file]').count(), 0)
  assert.equal(await page.locator('.shelf-link').count(), 2)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const search = page.getByRole('textbox', { name: 'Search entire library' })
  assert.ok((await search.boundingBox()).width >= 90, 'Keep sample search usable on a narrow desktop')
  const first = page.locator('.spine').first()
  await first.press('w')
  await first.click({ modifiers: ['Shift'] })
  await page.getByText(/illustrative entry/).waitFor()
  assert.equal(await page.locator('dialog a, dialog input[type=file]').count(), 0)
  await button(page, 'Close').click()
  await shelf(page, 'Studying Romans').click()
  await button(page, 'Edit Smart Shelf').click()
  await page.getByLabel('Shelf name').fill('Demo only')
  await button(page, 'Save changes').click()
  await heading(page, 'Demo only')
  await button(page, 'Exit sample').click()
  await page.locator('.welcome').waitFor()
  await button(page, 'Switch to light mode').waitFor()
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before)
  await page.reload()
  await button(page, 'Explore sample library').click()
  assert.equal(await shelf(page, 'Demo only').count(), 0)
  await page.getByRole('button', { name: /^Working Shelf\s*0$/ }).waitFor()
  await button(page, 'Use my library').click()
  await importBooks(page, books)
  assert.equal(await page.locator('.arrivals-link, .study-shelves').count(), 0)
  assert.ok((await page.locator('.spine').first().getAttribute('data-book')).startsWith('LLS:'))
})

test('the 66-book map opens only matching commentaries, and Forgotten corners excludes other discoveries', async (t) => {
  const page = await blank(t)
  await importBooks(page, books)
  await button(page, 'Library map').click()
  assert.match(page.url(), /#library-map$/)
  await page.reload()
  await heading(page, 'Library map')
  assert.equal(await page.locator('.map-grid button').count(), 66)
  assert.equal(await page.locator('.map-grid button:disabled').count(), 63)
  await page.getByText('3 commentaries covering 3 of 66 Bible books').waitFor()
  await page.getByText(/1 commentary could not be matched/).waitFor()
  await button(page, 'Romans · 2 commentaries').press('Enter')
  assert.deepEqual(await ids(page), ['LLS:FIRST', 'LLS:SECOND'])
  await button(page, 'Back').click()
  await heading(page, 'Library map')
  await button(page, 'Discover').click()
  await button(page, 'All discoveries').click()
  const search = page.getByRole('textbox', { name: 'Find a discovery' })
  await search.fill('forgotten')
  await search.press('Enter')
  await heading(page, 'Forgotten corners')
  assert.deepEqual(await ids(page), ['LLS:FIFTH', 'LLS:FIRST', 'LLS:FOURTH'])
})

test('multiselect counts repeated books once, excludes Smart Shelf destinations and resets on library replacement', async (t) => {
  const page = await blank(t)
  await importBooks(page, books)
  await button(page, 'Library map').click()
  await button(page, 'Romans · 2 commentaries').click()
  await button(page, 'Save Smart Shelf').click()
  await button(page, 'Create Smart Shelf').click()
  await heading(page, 'Romans')
  await button(page, 'All books').click()
  await page.getByLabel('View by').selectOption('scriptures')
  const repeated = page.locator('.shelves .spine[data-book="LLS:SECOND"]')
  assert.equal(await repeated.count(), 2)
  await repeated.first().click({ modifiers: ['Control'] })
  assert.equal(await repeated.last().getAttribute('aria-pressed'), 'true')
  await page.getByText('1 selected', { exact: true }).waitFor()
  await button(page, 'Select page').click()
  const visible = [...new Set(await ids(page))]
  await button(page, 'Review selection').click()
  const dialog = page.getByRole('dialog')
  assert.equal(await dialog.locator('.choices button').count(), visible.length)
  await button(dialog, 'Add to shelf').click()
  assert.equal(await dialog.getByText('Romans').count(), 0)
  await dialog.getByRole('button', { name: /Working Shelf/ }).click()
  await page.locator('.desk-btn').click()
  assert.deepEqual(await ids(page), visible)
  await page.locator('.spine').first().press('Space')
  await importBooks(page, updated, true)
  assert.equal(await button(page, 'Select books').getAttribute('aria-pressed'), 'false')
  await shelf(page, 'Romans').click()
  assert.deepEqual(await ids(page), ['LLS:ANOTHER', 'LLS:LATEST', 'LLS:SECOND'])
})

test('the map reports an empty library section without inventing commentary matches', async (t) => {
  const page = await blank(t)
  await importBooks(page, [['JAMES', 'Prayer in James', 'Devotional']])
  await button(page, 'Browse by').press('ArrowRight')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await heading(page, 'Library map')
  assert.equal(await page.locator('.map-grid button:disabled').count(), 66)
  assert.equal(await page.locator('.map-legend span').count(), 1)
  assert.equal(await button(page, 'All commentaries').count(), 0)
  await openCommentaries(page)
  const help = await page.locator('.empty').innerText()
  assert.match(help, /book type/i)
  assert.doesNotMatch(help, /fewer filters/)
  await button(page, 'Browse all books').click()
  assert.deepEqual(await ids(page), ['LLS:JAMES'])
})

test('a Smart Shelf tracks changes to map results, and arrivals persist through reload and backup', async (t) => {
  const page = await blank(t)
  await importBooks(page, books)
  assert.equal(await page.locator('.arrivals-link').count(), 0)
  await button(page, 'Library map').click()
  await button(page, 'Romans · 2 commentaries').click()
  await button(page, 'Save Smart Shelf').click()
  assert.equal(await page.getByLabel('Shelf name').inputValue(), 'Romans')
  assert.equal(await page.getByLabel('Library section', { exact: true }).inputValue(), 'commentaries')
  assert.equal(await page.getByLabel('Bible book', { exact: true }).inputValue(), 'Romans')
  await button(page, 'Create Smart Shelf').click()
  await heading(page, 'Romans')
  assert.equal(await button(page, 'Add books').count(), 0)
  assert.equal(await page.locator('.desk-item button[title=Remove]').count(), 0)
  await importBooks(page, updated, true)
  await page.reload()
  await button(page, '2 new arrivals').click()
  assert.deepEqual(await ids(page), ['LLS:ANOTHER', 'LLS:LATEST'])
  await shelf(page, 'Romans').click()
  assert.deepEqual(await ids(page), ['LLS:ANOTHER', 'LLS:LATEST', 'LLS:SECOND'])
  await page.locator('.spine').first().press('s')
  assert.equal(await page.locator('.room-destinations button').count(), 1)
  await button(page, 'Close').click()
  await button(page, 'Settings').click()
  const pending = page.waitForEvent('download')
  await button(page, 'Save full backup').click()
  const file = await pending
  const buffer = await readFile(await file.path())
  await button(page, 'Done').click()
  await importBooks(page, updated, true)
  assert.equal(await page.locator('.arrivals-link').count(), 0)
  await button(page, 'Settings').click()
  await page.locator('dialog input[accept*=".folio"]').setInputFiles({
    name: 'Saved.folio',
    mimeType: 'application/octet-stream',
    buffer,
  })
  await button(page, 'Replace setup').click()
  await page.locator('dialog').waitFor({ state: 'detached' })
  await page.reload()
  await button(page, '2 new arrivals').waitFor()
  await shelf(page, 'Romans').click()
  await button(page, 'Edit Smart Shelf').click()
  await page.getByLabel('Bible book', { exact: true }).selectOption('Genesis')
  await button(page, 'Save changes').click()
  assert.deepEqual(await ids(page), ['LLS:FOURTH'])
})

test('a long topic list can be searched from the keyboard without submitting or closing the shelf editor', async (t) => {
  const page = await blank(t)
  const list = Array.from({ length: 100 }, (_, i) => ['T' + i, 'Book ' + i, 'Monograph', 'Topic ' + i])
  await importBooks(page, list)
  await button(page.locator('main'), 'New Study Shelf').click()
  await button(page, 'Smart Shelf').click()
  await page.getByLabel('Shelf name').fill('A single topic')
  await page.getByLabel('Add filter').selectOption('subjects')
  await button(page, 'Topic').click()
  const find = page.getByLabel('Find topic')
  await find.press('Escape')
  assert.ok(await page.getByRole('dialog').isVisible())
  assert.ok(await find.isHidden())
  await button(page, 'Topic').click()
  await find.fill('Topic 85')
  await find.press('Enter')
  await page.getByText('1 book on this shelf now').waitFor()
  await button(page, 'Create Smart Shelf').click()
  assert.deepEqual(await ids(page), ['LLS:T85'])
})

test('a Smart Shelf combines search with filters and can wait for a future match', async (t) => {
  const page = await blank(t)
  await importBooks(page, books)
  await page.getByLabel('Search entire library').fill('Romans')
  await button(page, 'Filters').click()
  await button(page, 'Book type').click()
  await page.getByRole('button', { name: /^Bible Commentary/ }).click()
  await button(page, 'Save Smart Shelf').click()
  assert.equal(await page.getByLabel('Search words').inputValue(), 'Romans')
  assert.equal(
    await page.getByRole('combobox', { name: 'Book type', exact: true }).inputValue(),
    'Bible Commentary'
  )
  await button(page, 'Create Smart Shelf').click()
  await page.reload()
  await heading(page, 'Romans')
  assert.deepEqual(await ids(page), ['LLS:FIRST', 'LLS:SECOND'])
  await button(page, 'Create a Study Shelf').click()
  await button(page, 'Smart Shelf').click()
  await page.getByLabel('Shelf name').fill('Future reading')
  assert.ok(await button(page, 'Create Smart Shelf').isDisabled())
  await page.getByLabel('Add filter', { exact: true }).selectOption('scriptures')
  await page.getByLabel('Bible book', { exact: true }).selectOption('Jude')
  await button(page, 'Create Smart Shelf').click()
  await page.getByText('No matches yet', { exact: true }).waitFor()
  await importBooks(page, [...books, ['JUDE', 'Jude']], true)
  await shelf(page, 'Future reading').click()
  assert.deepEqual(await ids(page), ['LLS:JUDE'])
})
