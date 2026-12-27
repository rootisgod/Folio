import { parse } from '@babel/parser'
import { readdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { scripture } from '../prototype/catalogue.js'
import { languages } from '../prototype/languages.js'
import { translations } from '../prototype/i18n.js'

const app = new URL('../prototype/', import.meta.url)
const labels = new Set([
  'title',
  'aria-label',
  'aria-description',
  'aria-valuetext',
  'alt',
  'placeholder',
  'label',
  'description',
  'hint',
  'empty',
  'tag',
])
const fixed = new Set([
  'Folio',
  'Folio v',
  'Enter',
  'W',
  'S',
  'Esc',
  'Ctrl K',
  'Mac',
  'Windows',
  'LibraryCatalog',
  'catalog.db',
  'ΑΒΓΔΕΖΗ',
])

// Check both arms of conditional labels. Expressions that refer to data are
// intentionally left alone. Declare their app-owned labels once with msg().
function literals(node, accept) {
  if (!node) return
  if (node.type === 'StringLiteral' || node.type === 'JSXText') accept(node.value)
  if (
    node.type === 'ConditionalExpression' ||
    node.type === 'LogicalExpression' ||
    (node.type === 'BinaryExpression' && node.operator === '+')
  ) {
    literals(node.consequent || node.left, accept)
    literals(node.alternate || node.right, accept)
  }
  if (node.type === 'JSXExpressionContainer') literals(node.expression, accept)
  if (node.type === 'TemplateLiteral') node.quasis.forEach((part) => accept(part.value.cooked))
}

export function collectMessages(source, file = 'source.jsx', messages = new Set()) {
  const tree = parse(source, { sourceType: 'module', plugins: ['jsx', 'importAttributes'] })
  function visit(node, inFunction = false) {
    if (!node?.type) return
    const deferred = inFunction || node.type.includes('Function') || node.type.endsWith('Method')
    if (node.type === 'CallExpression' && ['msg', 't', 'rich'].includes(node.callee.name)) {
      if (!deferred && node.callee.name !== 'msg')
        throw Error(
          file + ':' + node.loc.start.line + ' — use msg() for a shared label and t() when rendering'
        )
      if (node.arguments[0]?.type === 'TemplateLiteral' && node.arguments[0].expressions.length)
        throw Error(file + ':' + node.loc.start.line + ' — use named placeholders for translated values')
      literals(node.arguments[0], (key) => messages.add(key))
    }
    function checkLabel(child) {
      literals(child, (value) => {
        const text = value.trim()
        if (/\p{L}/u.test(text) && !fixed.has(text))
          throw Error(file + ':' + child.loc.start.line + ' — wrap this label in t(): ' + text)
      })
    }
    if (node.type === 'JSXElement' && node.openingElement.name.name !== 'code')
      node.children.forEach(checkLabel)
    if (node.type === 'JSXFragment') node.children.forEach(checkLabel)
    if (node.type === 'JSXAttribute' && labels.has(node.name.name)) checkLabel(node.value)

    for (const child of Object.values(node)) {
      if (Array.isArray(child)) child.forEach((item) => visit(item, deferred))
      else if (child?.type) visit(child, deferred)
    }
  }
  visit(tree.program)
  return messages
}

const slots = (text) => (text.match(/\{\w+\}/g) || []).sort().join(' ')
export function validateMessages(messages, dictionary, code) {
  const errors = []
  for (const key of messages) {
    const value = dictionary[key]
    if (!Object.hasOwn(dictionary, key) || typeof value !== 'string' || !value.trim())
      errors.push('Missing translation for ' + key)
    else if (slots(key) !== slots(value) || /[{}]/.test(value.replace(/\{\w+\}/g, '')))
      errors.push('Check placeholders in ' + key)
  }
  for (const key of Object.keys(dictionary))
    if (!messages.has(key)) errors.push('Unused translation for ' + key)
  if (errors.length) throw Error(code + ' (' + errors.length + ' errors)\n' + errors.join('\n'))
}

export function checkTranslations() {
  const messages = new Set(scripture)
  for (const file of readdirSync(app, { recursive: true })) {
    if (!/\.jsx?$/.test(file)) continue
    collectMessages(readFileSync(new URL(file.replaceAll('\\', '/'), app), 'utf8'), file, messages)
  }
  const codes = Object.keys(languages).filter((code) => code !== 'en')
  if (codes.length !== Object.keys(translations).length)
    throw Error('Match the interface language options to the bundled translation files.')
  for (const code of codes) {
    if (!translations[code]) throw Error('Missing translation file for ' + code)
    validateMessages(messages, translations[code], code)
  }
  console.log('Checked ' + messages.size + ' messages in ' + (codes.length + 1) + ' interface languages.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkTranslations()
