import { build } from 'esbuild'
import { zipSync, unzipSync } from 'fflate'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { createServer } from 'node:http'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageServer } from './scripts/package-server.mjs'
import { validateSpines } from './prototype/spines/validate.mjs'
import { checkTranslations } from './scripts/check-translations.mjs'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a numeric Folio release version.')
checkTranslations()
await validateSpines()
const pages = process.argv.includes('--pages')
const server = process.argv.includes('--server')
if (pages && server) throw Error('Build the website and server separately.')
// The offline file, Pages and the optional server all use the same application entry point.
const options = {
  bundle: true,
  write: false,
  outdir: 'local',
  minify: true,
  jsx: 'automatic',
  target: ['chrome112', 'safari17', 'firefox120'],
  legalComments: 'inline',
}
// Keep SQLite and its worker inside the hashed script, even in the single-file
// edition. The browser only creates the worker when a reader chooses a file.
const worker = await build({
  ...options,
  entryPoints: ['prototype/refresh-worker.js'],
  loader: { '.wasm': 'binary' },
  define: { 'import.meta.url': 'self.location.href' },
})
const refreshWorker = gzipSync(worker.outputFiles[0].contents).toString('base64')
const coverWorker = (pages || server)
  ? (await build({ ...options, entryPoints: ['prototype/cover-worker.js'] })).outputFiles[0].text
  : null
const firstPaint = (await build({ ...options, entryPoints: ['prototype/first-paint.js'] })).outputFiles[0]
  .text
const scriptHash = (text) => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'"
async function bundle(mode) {
  const { outputFiles } = await build({
    ...options,
    entryPoints:
      mode === 'offline' ? ['prototype/main.jsx', 'prototype/spines/standalone.jsx'] : ['prototype/main.jsx'],
    loader: { '.png': mode === 'pages' ? 'file' : 'dataurl', '.woff2': 'dataurl' },
    define: { FOLIO_REFRESH_WORKER: JSON.stringify(refreshWorker), FOLIO_SERVER: String(mode === 'server') },
    assetNames: '[name]',
  })
  return { mode, files: Object.fromEntries(outputFiles.map((file) => [basename(file.path), file])) }
}
const source = 'LogosLibrary-2026-12-19.xml'
const licences = await Promise.all(
  [
    '@fontsource-variable/cinzel',
    '@fontsource-variable/dm-sans',
    '@fontsource-variable/fraunces',
    '@fontsource-variable/newsreader',
    'lucide-react',
    'react',
    'react-dom',
    'fflate',
    '@sqlite.org/sqlite-wasm',
  ].map(async (name) => {
    const license = name === '@sqlite.org/sqlite-wasm' ? 'LICENSE.md' : 'LICENSE'
    return name + '\n' + (await readFile('node_modules/' + name + '/' + license, 'utf8'))
  })
)
// The curated starting selection only ships in the personal edition.
const opening =
  '1.0.710 CROSSOFCHRIST TOTC01GESTEINMANN TOTC02EXUS TOTC03LESKLAR SURPRISEDHOPE 7.0.1 PNTC66RO2 PNTC70EPH PNTCPHP LBD BSTUS61MT BSTUS62MK 10.10.1 14.0.1 NIVAC64JN NIVAC65AC SIMPLYCHRISTIAN STTHISELTON 20.20.1 29.6.8 29.12.3 CARTABIBLEATLAS 1.0.171 BSCCHRSTNTY JESUSVICTYGOD RESSONOFGOD'
function html({ mode, files }, { data = '', entry = 'main' } = {}) {
  const site = mode === 'pages'
  const remote = mode === 'server'
  if (mode !== 'offline' && data) throw Error('A hosted app cannot embed a library.')
  const script = files[entry + '.js'].text.replaceAll(/<\/script/gi, '<\\/script')
  const profile = remote
    ? 'folio-server-v1'
    : entry === 'main'
      ? 'folio-prototype-v1-' + (data ? 'personal' : 'blank')
      : 'folio-spine-guide'
  const meta =
    site || remote
      ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none';${remote ? " connect-src 'self';" : ''} base-uri 'none'; form-action 'none'; script-src ${scriptHash(firstPaint)} ${scriptHash(script)} 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'unsafe-inline'; font-src data:; img-src 'self' data: blob: https://covers.logoscdn.com">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect fill='%232b1e18' width='32' height='32' rx='7'/%3E%3Cpath fill='none' stroke='%23efca82' stroke-width='2' stroke-linejoin='round' d='M16 25Q11 21 5 21V8Q11 8 16 12Q21 8 27 8V21Q21 21 16 25V12'/%3E%3C/svg%3E">
<meta name="description" content="Browse your Logos library on virtual bookshelves. Open an XML export in your desktop browser or download Folio to use offline.">`
      : '<meta name="robots" content="noindex,nofollow">'
  return `<!doctype html><html lang="en-GB" data-profile="${profile}" data-version="${version}"${site ? ' data-hosted' : remote ? ' data-server' : ''}>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="referrer" content="${remote ? 'same-origin' : 'no-referrer'}">${meta}
<script>${firstPaint}</script>
<title>Folio · ${entry === 'main' ? 'Logos library' : 'Spine guide'}</title><style>${files[entry + '.css'].text}</style></head>
<body><div id="root"><div class="loading">Folio…</div></div>
${entry === 'main' ? `<script type="application/octet-stream" data-name="${data ? source : ''}" data-opening="${data ? opening : ''}" id="library">${data}</script>` : ''}
<script>${script}</script><!-- ${licences.join('\n').replaceAll('--', '- -')} --></body></html>`
}
function checkBlank(blank) {
  const empty = '<script type="application/octet-stream" data-name="" data-opening="" id="library"></script>'
  if (!blank.includes(empty) || blank.includes(source) || blank.includes(opening)) {
    throw Error('Public copies must contain an empty library.')
  }
  return blank
}
function blankZip(blank) {
  const entry = Buffer.from(blank)
  const zip = zipSync({ 'Folio.html': entry })
  const files = unzipSync(zip)
  if (Object.keys(files).length !== 1 || !entry.equals(files['Folio.html'])) {
    throw Error('The ZIP did not reproduce the blank app.')
  }
  return zip
}

const app = await bundle(server ? 'server' : 'offline')
const blank = checkBlank(html(app))
if (server) {
  await packageServer(blank, version, coverWorker)
} else if (pages) {
  // Build both public copies from source without even opening the personal catalogue.
  // The website fetches shelf artwork only when it is first displayed.
  const site = await bundle('pages')
  const files = new Map([
    ['.nojekyll', ''],
    ['Folio.zip', blankZip(blank)],
    ['folio-covers.js', coverWorker],
    ['rooms.png', site.files['rooms.png'].contents],
    ['shelf.png', site.files['shelf.png'].contents],
    ['index.html', checkBlank(html(site))],
  ])
  await mkdir('output/pages', { recursive: true })
  for (const file of await readdir('output/pages', { withFileTypes: true })) {
    if (!file.isFile() || !files.has(file.name))
      throw Error('Unexpected file in output/pages. Check before publishing.')
  }
  for (const [name, content] of files) await writeFile('output/pages/' + name, content)
  console.log('Built output/pages with a blank website and offline ZIP. Nothing has been published.')
} else {
  const catalogue = await readFile('libraries/' + source).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  await writeFile('Spine-Guide.html', html(app, { entry: 'standalone' }))
  await writeFile('Folio-blank.html', blank)
  if (catalogue) await writeFile('Folio.html', html(app, { data: gzipSync(catalogue).toString('base64') }))
  console.log('Built Spine-Guide.html without the catalogue.')
  console.log(
    catalogue
      ? 'Built Folio.html with the local catalogue and Folio-blank.html without it.'
      : 'Built Folio-blank.html. Import a Logos export to begin.'
  )
  if (process.argv.includes('--zip')) {
    await mkdir('output', { recursive: true })
    await writeFile('output/Folio.zip', blankZip(blank))
    console.log('Created output/Folio.zip with one blank Folio.html.')
  }
  if (process.argv.includes('--serve')) serve(catalogue)
}
function serve(catalogue) {
  const port = 4317
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    if (!['/', '/Folio.html', '/Folio-blank.html', '/Spine-Guide.html'].includes(path)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(
      await readFile(
        path === '/Spine-Guide.html'
          ? 'Spine-Guide.html'
          : !catalogue || path === '/Folio-blank.html'
            ? 'Folio-blank.html'
            : 'Folio.html'
      )
    )
  })
  server.listen(port, '127.0.0.1', () => console.log('Folio is available at http://127.0.0.1:' + port))
}
