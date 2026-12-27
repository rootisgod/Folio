import assert from 'node:assert/strict'
import test from 'node:test'
import { checkTranslations, collectMessages, validateMessages } from '../scripts/check-translations.mjs'
import { languages } from '../prototype/languages.js'
import { setLanguage, count, qty, t, periodLabel, inlineLabel } from '../prototype/i18n.js'

test('every language covers all current interface messages, dynamic labels and Bible names', () => {
  checkTranslations()
  for (const code of Object.keys(languages)) {
    assert.equal(setLanguage(code), code)
    if (code !== 'en') assert.notEqual(t('Commentaries'), 'Commentaries')
    assert.ok(t('Saved “{name}”', { name: 'Settings {name}' }).includes('Settings {name}'))
    assert.ok(count(23456).includes(qty(23456)))
  }
  assert.equal(setLanguage('constructor'), 'en')
  assert.equal(count(1), '1 book')
})

test('localized counts use the language’s number formatting and plural rules', () => {
  setLanguage('de')
  assert.equal(count(1, 'series'), '1 Reihe')
  assert.equal(count(1300, 'series'), '1.300 Reihen')
  assert.equal(inlineLabel(t('Book type')), 'Buchtyp')
  assert.equal(periodLabel('1800s'), '1800–1899')
  assert.equal(periodLabel('1990s'), '1990–1999')
  setLanguage('fr')
  assert.equal(count(0), '0 livre')
  assert.equal(count(2), '2 livres')
  setLanguage('ko')
  assert.equal(count(1), '책 1권')
  assert.equal(count(2), '책 2권')
  setLanguage('en')
  assert.equal(periodLabel('1990s'), '1990s')
})

test('new controls and options must use the translation helper', () => {
  for (const source of [
    '<button>New feature</button>',
    '<input placeholder="Find a book" />',
    '<option value="brief">Brief</option>',
    '<Box label={enabled ? "Enabled" : "Disabled"}/>',
    '<button aria-label="Show menu" />',
    '<button>{"Add " + name}</button>',
  ])
    assert.throws(() => collectMessages(source), /wrap this label/)
  assert.throws(() => collectMessages("const labels = { book: t('Book') }"), /use msg/)
  assert.throws(() => collectMessages('const label = () => t(`Add ${name}`)'), /named placeholders/)
  const keys = collectMessages(`const name = msg('Example')
    const body = () => <><button title={t(active ? 'Off' : 'On')}>{t(name)}</button>
      {rich('Open {link}', {link: <b>{t('Help')}</b>})}</>`)
  assert.deepEqual(keys, new Set(['Example', 'On', 'Off', 'Open {link}', 'Help']))
})

test('missing, stale, empty or damaged messages stop the build, reordered slots work', () => {
  const key = '{item} of {total}'
  const check = (table) => validateMessages(new Set([key]), table, 'example')
  assert.throws(() => check({}), /Missing translation/)
  assert.throws(() => check({ [key]: '  ' }), /Missing translation/)
  for (const value of ['{item}', '{item} {item}', '{item} {total} {', '{num} of {total}'])
    assert.throws(() => check({ [key]: value }), /placeholders/)
  assert.throws(() => check({ [key]: key, old: 'old' }), /Unused translation/)
  check({ [key]: '{total} 중 {item}' })
})
