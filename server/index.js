import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import release from '../package.json' with { type: 'json' }
import { configuration } from './config.js'
import { openLibrary } from './database.js'
import { createFolioServer } from './http.js'

function start() {
  const directory = fileURLToPath(new URL('.', import.meta.url))
  const config = configuration(process.env, directory)
  const page = readFileSync(join(directory, 'Folio.html'))
  if (!page.subarray(0, 512).includes('data-version="' + release.version + '" data-server')) {
    throw Error('The server needs its matching blank Folio.html. Extract the complete Folio-Server.zip.')
  }
  process.umask(0o077)
  mkdirSync(config.data, { recursive: true })
  const db = openLibrary(join(config.data, 'folio.db'))
  const server = createFolioServer(config, db, page, release.version, FOLIO_COVER_WORKER)
  server.once('error', (error) => {
    db.close()
    console.error(
      error.code === 'EADDRINUSE' ? 'Port in use. Stop the other server or set FOLIO_PORT.' : error.message
    )
    process.exitCode = 1
  })
  server.listen(config.port, config.host, () => {
    const origin = config.origin?.origin || 'http://127.0.0.1:' + config.port
    console.log('Folio Server v' + release.version + ' ready at ' + origin)
    if (config.password) console.log('Sign in as folio with your configured password.')
    console.log('Keep this window open. Press Ctrl+C to stop.')
  })
  function shutdown() {
    server.close(() => db.close())
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

try {
  start()
} catch (error) {
  console.error('Folio Server could not start.', error.message)
  process.exitCode = 1
}
