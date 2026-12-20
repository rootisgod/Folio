// Build the public, alphabetised guide from the same data as both Folio editions.
import '../build.mjs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { findBrowser } from './browser.mjs'

const browser = findBrowser()

await mkdir('output/pdf', { recursive: true })
await mkdir('local', { recursive: true })
const url = pathToFileURL(resolve('Spine-Guide.html'))
url.searchParams.set('order', 'az')
const proof = resolve('local', 'guide-' + randomUUID() + '.pdf')
const target = 'output/pdf/Folio-Spine-Guide.pdf'
try {
  await promisify(execFile)(
    browser,
    [
      '--headless',
      '--no-first-run',
      '--disable-extensions',
      '--disable-gpu',
      '--disable-background-networking',
      '--user-data-dir=' + resolve('local', 'render-profile'),
      '--no-pdf-header-footer',
      '--run-all-compositor-stages-before-draw',
      '--timeout=10000',
      '--print-to-pdf=' + proof,
      url.href,
    ],
    { windowsHide: true, timeout: 90000 }
  )
  const file = await readFile(proof)
  if (
    file.subarray(0, 5).toString() !== '%PDF-' ||
    !file.includes('%%EOF') ||
    !file.includes('https://bestcommentaries.com/')
  ) {
    throw Error('The guide PDF is incomplete. The previous edition was kept.')
  }
  await writeFile(target, file)
  console.log('Printed ' + target)
} finally {
  if (existsSync(proof)) await unlink(proof)
}
