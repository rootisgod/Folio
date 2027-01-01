import { build } from 'esbuild'
import { unzipSync, zipSync } from 'fflate'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

// Only package this allowlist. The generated folder can contain an existing
// data/ directory, .env, TLS keys and unrelated backups from an earlier run.
export async function packageServer(html, version, coverWorker) {
  const { outputFiles } = await build({
    entryPoints: ['server/index.js'],
    bundle: true,
    platform: 'node',
    target: 'node24',
    define: { FOLIO_COVER_WORKER: JSON.stringify(coverWorker) },
    format: 'esm',
    write: false,
  })
  const manifest = {
    name: 'folio-server',
    version,
    private: true,
    type: 'module',
    scripts: { start: 'node server.js' },
    engines: { node: '24.x || 26.x' },
  }
  const shell = (await readFile('server/start.sh', 'utf8')).replaceAll('\r\n', '\n')
  const files = {
    'Folio.html': html,
    'server.js': outputFiles[0].contents,
    'package.json': JSON.stringify(manifest, null, 2) + '\n',
    'Start-Windows.bat': (await readFile('server/Start-Windows.bat', 'utf8')).replace(/\r?\n/g, '\r\n'),
    'Start-Mac.command': shell,
    'Start-Linux.sh': shell,
    'README.md': await readFile('docs/server.md'),
    Dockerfile: await readFile('Dockerfile'),
    'compose.yaml': await readFile('compose.yaml'),
    '.dockerignore': '**\n!Folio.html\n!server.js\n!package.json\n',
  }
  const entries = {}
  await mkdir('output/server', { recursive: true })
  for (const [name, contents] of Object.entries(files)) {
    const mode = /\.(command|sh)$/.test(name) ? 0o755 : 0o644
    const bytes = Buffer.from(contents)
    entries[name] = [bytes, { os: 3, attrs: (0o100000 + mode) * 65536 }]
    await writeFile('output/server/' + name, bytes, { mode })
  }
  const zip = zipSync(entries)
  const extracted = unzipSync(zip)
  for (const [name, [bytes]] of Object.entries(entries)) {
    if (!bytes.equals(extracted[name])) throw Error('Server ZIP check failed for ' + name)
  }
  await writeFile('output/Folio-Server.zip', zip)
  console.log('Created output/Folio-Server.zip. Run locally with node output/server/server.js.')
}
