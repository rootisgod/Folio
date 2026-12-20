import { build } from 'esbuild'
import { zipSync, unzipSync } from 'fflate'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { validateSpines } from './prototype/spines/validate.mjs'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))

await validateSpines()
// The two app editions and the smaller standalone guide work offline.
const { outputFiles } = await build({
  entryPoints: ['prototype/main.jsx', 'prototype/spines/standalone.jsx'],
  bundle: true,
  write: false,
  outdir: 'local',
  loader: { '.png': 'dataurl', '.woff2': 'dataurl' },
  minify: true,
  jsx: 'automatic',
  target: ['chrome112', 'safari17', 'firefox120'],
  legalComments: 'inline',
})
const part = (name) => outputFiles.find((f) => f.path.endsWith(name)).text
const js = (name) => part(name + '.js').replaceAll(/<\/script/gi, '<\\/script')
const source = 'LogosLibrary-2026-12-19.xml'
const catalogue = await readFile('libraries/' + source).catch((error) => {
  if (error.code !== 'ENOENT') throw error
})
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
  ].map(async (name) => name + '\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8')))
)
// The curated starting selection only ships in the personal edition.
const opening =
  '1.0.710 CROSSOFCHRIST TOTC01GESTEINMANN TOTC02EXUS TOTC03LESKLAR SURPRISEDHOPE 7.0.1 PNTC66RO2 PNTC70EPH PNTCPHP LBD BSTUS61MT BSTUS62MK 10.10.1 14.0.1 NIVAC64JN NIVAC65AC SIMPLYCHRISTIAN STTHISELTON 20.20.1 29.6.8 29.12.3 CARTABIBLEATLAS 1.0.171 BSCCHRSTNTY JESUSVICTYGOD RESSONOFGOD'
const html = (data = '', entry = 'main') => `<!doctype html><html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">
<title>Folio · ${entry === 'main' ? 'Logos library' : 'Spine guide'}</title><style>${part(entry + '.css')}</style></head>
<body><div id="root"><div class="loading">Opening Folio…</div></div>
${entry === 'main' ? `<script type="application/octet-stream" data-name="${data ? source : ''}" data-opening="${data ? opening : ''}" id="library">${data}</script>` : ''}
<script>${js(entry)}</script><!-- ${licences.join('\n').replaceAll('--', '- -')} --></body></html>`
const blank = html()
await writeFile('Spine-Guide.html', html('', 'standalone'))
await writeFile('Folio-blank.html', blank)
if (catalogue) await writeFile('Folio.html', html(gzipSync(catalogue).toString('base64')))
console.log('Built Spine-Guide.html without the catalogue.')
console.log(
  catalogue
    ? 'Built Folio.html with the local catalogue and Folio-blank.html without it.'
    : 'Built Folio-blank.html. Import a Logos export to begin.'
)
if (process.argv.includes('--zip')) {
  // Never package the working directory or the personal Folio.html on disk.
  const empty = '<script type="application/octet-stream" data-name="" data-opening="" id="library"></script>'
  if (!blank.includes(empty) || blank.includes(source) || blank.includes(opening)) {
    throw Error('The download must contain an empty library.')
  }
  const entry = Buffer.from(blank)
  const zip = zipSync({ 'Folio.html': entry })
  const files = unzipSync(zip)
  if (Object.keys(files).length !== 1 || !entry.equals(files['Folio.html'])) {
    throw Error('The ZIP did not reproduce the blank app.')
  }
  await mkdir('output', { recursive: true })
  await writeFile('output/Folio.zip', zip)
  console.log('Created output/Folio.zip with one blank Folio.html.')
}
if (process.argv.includes('--serve')) {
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
