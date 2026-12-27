import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { findBrowser } from '../scripts/browser.mjs'
import { languages, localeFor } from '../prototype/languages.js'
import { translations } from '../prototype/i18n.js'

const root = new URL('../', import.meta.url)
const { version } = JSON.parse(await readFile(new URL('package.json', root)))
const button = (page, name) => page.getByRole('button', { name, exact: true })
const picker = (page) => page.locator('.language-picker select')
const workspace = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem(document.documentElement.dataset.profile)))
let browser
before(async () => {
  browser = await chromium.launch({ executablePath: findBrowser(chromium.executablePath()) })
})
after(() => browser?.close())

async function open(context, file = 'Folio-blank.html') {
  const page = await browser.newPage({ offline: true, viewport: { width: 1024, height: 768 } })
  const errors = []
  page.setDefaultTimeout(7000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) errors.push(request.url())
  })
  context.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  await page.goto(new URL(file, root).href)
  await picker(page).waitFor()
  assert.equal(await page.locator('.folio-version').innerText(), 'Folio v' + version)
  return page
}

// Both the book and the shelf deliberately have the same names as controls.
async function importGerman(page) {
  await picker(page).selectOption('de')
  await page.locator('input[accept*=".xml"]').setInputFiles({
    name: 'Bibliothek.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      '<library><book id="LLS:TEST"><title>Settings</title><type>Bibelkommentar</type><subjects>Bible. N.T. Romans</subjects></book></library>'
    ),
  })
  await page.locator('.delta').waitFor()
  await page.locator('input[type="checkbox"]').uncheck()
  await button(page, 'Bibliothek öffnen').click()
  await page.getByRole('heading', { name: 'Meine Bibliothek' }).waitFor()
}

test('all language choices update open settings, navigation, accessible labels and version offline', async (context) => {
  const page = await open(context)
  assert.equal(await picker(page).inputValue(), 'en')
  assert.deepEqual(await picker(page).locator('option').allTextContents(), Object.values(languages))
  await importGerman(page)
  await button(page, 'Einstellungen').click()
  const settings = page.locator('dialog.library-settings')
  await page.locator('#appearance').selectOption('dark')
  for (const code of Object.keys(languages)) {
    const message = (key) => translations[code]?.[key] ?? key
    await picker(page).selectOption(code)
    assert.equal(await page.locator('html').getAttribute('lang'), localeFor(code))
    assert.equal(await page.title(), 'Folio · ' + message('Logos library'))
    assert.equal(await settings.getAttribute('aria-label'), message('Library settings'))
    assert.equal(await picker(page).getAttribute('aria-label'), message('Interface language'))
    assert.equal(await settings.locator('.folio-version').innerText(), 'Folio v' + version)
    assert.equal(
      await page.locator('.search input').getAttribute('placeholder'),
      message('Search books, authors, subjects…')
    )
    assert.equal(
      await page
        .locator('.volumes .volume')
        .nth(2)
        .innerText()
        .then((text) => text.trim().endsWith(message('Discover'))),
      true
    )
    assert.equal(await page.locator('#appearance').inputValue(), 'dark')
    assert.equal((await workspace(page)).language, code)
    assert.deepEqual(
      await page.evaluate(() =>
        Array.from(document.querySelectorAll('.binding, .topbar, dialog, .modal-content, .setting'))
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => el.className)
      ),
      [],
      code
    )
  }
  await page.reload()
  await button(page, '設定').waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-TW')
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
})

test('switching in a German commentary view preserves books, shelf names, Smart Shelf rules and links', async (context) => {
  const page = await open(context)
  await importGerman(page)
  await button(page, 'Bibliothekskarte').click()
  await button(page, 'Römer · 1 Kommentar').click()
  await button(page, 'Smart-Regal speichern').click()
  const name = page.getByLabel('Regalname')
  assert.equal(await name.inputValue(), 'Römer')
  await name.fill('Discover')
  await button(page, 'Smart-Regal erstellen').click()
  await page.locator('.browse h1').getByText('Discover', { exact: true }).waitFor()
  const before = await workspace(page)
  const address = page.url()
  assert.deepEqual(before.projects[0].rule.filters, [
    { field: 'rooms', value: 'commentaries' },
    { field: 'scriptures', value: 'Romans' },
  ])
  await button(page, 'Einstellungen').click()
  await picker(page).selectOption('fr')
  await button(page, 'Terminé').click()
  await page.locator('.browse .spine[data-book="LLS:TEST"]').first().click()
  const book = page.locator('dialog.details')
  assert.equal(await book.locator('h2').first().innerText(), 'Settings')
  assert.equal(
    await book
      .locator('.eyebrow')
      .first()
      .innerText()
      .then((text) => text.toLowerCase()),
    'bibelkommentar'
  )
  await button(page, 'Fermer').click()
  assert.equal(page.url(), address)
  assert.equal(await page.locator('.browse h1').innerText(), 'Discover')
  assert.match(await page.locator('.browse .title-block').innerText(), /Romains/)
  assert.deepEqual((await workspace(page)).projects, before.projects)
  await page.reload()
  await page.locator('.browse .spine[data-book="LLS:TEST"]').first().waitFor()
})

test('the sample, restored backups and pre-language backups retain the right preferences', async (context) => {
  const page = await open(context)
  await picker(page).selectOption('es')
  await page.reload()
  await button(page, 'Explorar biblioteca de ejemplo').click()
  await picker(page).selectOption('fr')
  await page.locator('.sidebar').getByText('Étude de Romains').waitFor()
  await button(page, 'Quitter l’exemple').click()
  await page.locator('.welcome').waitFor()
  assert.equal(await picker(page).inputValue(), 'es')
  await importGerman(page)
  await button(page, 'Einstellungen').click()
  const download = page.waitForEvent('download')
  await button(page, 'Vollständig sichern').click()
  const saved = await readFile(await (await download).path())
  const files = unzipSync(saved)
  const setup = JSON.parse(strFromU8(files['setup.json']))
  assert.equal(setup.workspace.language, 'de')
  delete setup.workspace.language
  const legacy = Buffer.from(zipSync({ ...files, 'setup.json': strToU8(JSON.stringify(setup)) }))
  await picker(page).selectOption('fr')
  for (const [buffer, expected] of [
    [legacy, 'fr'],
    [saved, 'de'],
  ]) {
    await page
      .locator('dialog input[accept*=".folio"]')
      .setInputFiles({ name: 'Setup.folio', mimeType: 'application/octet-stream', buffer })
    await button(page, 'Remplacer la configuration').click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    await page.reload()
    await button(page, translations[expected].Settings).waitFor()
    assert.equal((await workspace(page)).language, expected)
    await button(page, translations[expected].Settings).click()
  }
})

test('the standalone Spine Guide remembers language and appearance together', async (context) => {
  const page = await open(context, 'Spine-Guide.html')
  await picker(page).selectOption('ko')
  await page.locator('.appearance-button').click()
  await page.reload()
  assert.equal(await picker(page).inputValue(), 'ko')
  assert.equal(await page.locator('.sg-head h1').innerText(), '책등 가이드')
  assert.equal(await page.title(), 'Folio · 책등 가이드')
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await picker(page).selectOption('en')
  await page.reload()
  assert.equal(await page.locator('.sg-head h1').innerText(), 'Spine guide')
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
})
