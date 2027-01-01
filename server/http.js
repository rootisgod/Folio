import { createServer as http } from 'node:http'
import { createServer as https } from 'node:https'
import { promisify } from 'node:util'
import { gzip, gzipSync } from 'node:zlib'
import { BackupError, maxBackup, maxMetadata, maxPhoto } from '../prototype/backup.js'
import { authentication, requestOrigin } from './config.js'
import { CapacityError, Conflict } from './database.js'

const compress = promisify(gzip)
const token = /^"([a-f0-9-]{36})"$/
const etag = (revision) => '"' + revision + '"'
const acceptsGzip = (req) => /\bgzip\b/.test(req.headers['accept-encoding'] || '')

class HttpError extends Error {
  constructor(status) {
    super()
    this.status = status
  }
}

async function read(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw new HttpError(413)
  const chunks = []
  let length = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    if (length > limit) throw new HttpError(413)
    chunks.push(chunk)
  }
  if (!req.complete || !length) throw new HttpError(400)
  return Buffer.concat(chunks, length)
}

function expectType(req, type) {
  if (req.headers['content-type']?.split(';')[0] !== type || req.headers['content-encoding']) {
    throw new HttpError(415)
  }
}

async function update(req, path, db, expected) {
  const { method } = req
  if (path === '/api/photo') {
    const id = req.headers['x-folio-book']
    if (method === 'DELETE') return db.deletePhoto(expected, id)
    if (method !== 'PUT') throw new HttpError(405)
    return db.savePhoto(expected, id, req.headers['content-type'], await read(req, maxPhoto))
  }
  if (method !== 'PUT') throw new HttpError(405)
  if (path === '/api/restore') {
    expectType(req, 'application/octet-stream')
    const file = new Blob([await read(req, maxBackup)])
    return db.restore(expected, file)
  }
  if (!['/api/library', '/api/workspace', '/api/strips'].includes(path)) throw new HttpError(404)
  expectType(req, 'application/json')
  const body = JSON.parse((await read(req, maxMetadata)).toString('utf8'))
  if (path === '/api/library') return db.importLibrary(expected, body?.library, body?.workspace)
  if (path === '/api/workspace') return db.saveWorkspace(expected, body)
  return db.saveStrips(expected, body)
}

async function json(req, res, data) {
  const bytes = Buffer.from(JSON.stringify(data))
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('ETag', etag(data.revision))
  if (bytes.length > 4096 && acceptsGzip(req)) {
    res.setHeader('Content-Encoding', 'gzip')
    return res.end(await compress(bytes, { level: 3 }))
  }
  res.end(bytes)
}

async function api(req, res, url, db, version) {
  const path = url.pathname
  if (req.method === 'GET' && /^\/api\/photos\/[a-f0-9-]{36}$/.test(path)) {
    const row = db.photo(path.split('/').pop())
    if (!row) throw new HttpError(404)
    res.writeHead(200, { 'Content-Type': row.type }).end(row.image)
    return
  }
  // Require an explicit, same-origin browser request. Old tabs cannot write
  // across a server upgrade with a different understanding of the setup.
  if (req.headers['x-folio-version'] !== version) throw new HttpError(409)
  if (req.method === 'GET' && path === '/api/state') {
    const revision = token.exec(req.headers['if-none-match'])?.[1]
    const state = db.snapshot({
      revision,
      libraryRevision: url.searchParams.get('library'),
      artworkRevision: url.searchParams.get('artwork'),
    })
    if (!state) return res.writeHead(304, { ETag: etag(revision) }).end()
    return json(req, res, state)
  }
  const expected = token.exec(req.headers['if-match'])?.[1]
  if (!expected) throw new HttpError(428)
  if (req.method === 'GET' && path === '/api/backup') {
    const file = await db.backup(expected, req.headers['x-folio-target'])
    const date = new Date().toISOString().slice(0, 10)
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="Folio-' + date + '.folio"',
      'Content-Length': file.size,
    })
    return res.end(new Uint8Array(await file.arrayBuffer()))
  }
  return json(req, res, await update(req, path, db, expected))
}

// Serve the blank application, its cover worker and its private API. Never
// resolve a URL to a filesystem path, including within the data directory.
export function createFolioServer(config, db, page, version, coverWorker) {
  const authorised = authentication(config.password)
  const zipped = gzipSync(page)
  async function handle(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    const origin = requestOrigin(req, config)
    if (!origin || !req.url.startsWith('/') || req.url.startsWith('//')) throw new HttpError(403)
    const url = new URL(req.url, origin)
    if (url.origin !== origin) throw new HttpError(403)
    if (url.pathname.startsWith('/api/')) {
      const source = req.headers['sec-fetch-site']
      if (
        (source && source !== 'same-origin') ||
        ((req.method !== 'GET' || req.headers.origin) && req.headers.origin !== origin)
      ) {
        throw new HttpError(403)
      }
    }
    if (!authorised(req.headers.authorization)) {
      res.setHeader('WWW-Authenticate', 'Basic realm="Folio", charset="UTF-8"')
      throw new HttpError(401)
    }
    if (coverWorker && url.pathname === '/folio-covers.js' && ['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
      return res.end(coverWorker)
    }
    if (url.pathname === '/' && ['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      if (acceptsGzip(req)) {
        res.setHeader('Content-Encoding', 'gzip')
        return res.end(zipped)
      }
      return res.end(page)
    }
    if (!url.pathname.startsWith('/api/')) throw new HttpError(404)
    return api(req, res, url, db, version)
  }
  const server = config.tls ? https(config.tls) : http()
  server.on('request', (req, res) => {
    handle(req, res).catch((error) => {
      const status =
        error instanceof HttpError
          ? error.status
          : error instanceof Conflict
            ? 412
            : error instanceof CapacityError
              ? 413
              : error instanceof BackupError || error instanceof SyntaxError
                ? 400
                : 500
      if (status === 500) console.error('Request failed', error.code || error.name)
      if (!req.complete && !res.headersSent) res.setHeader('Connection', 'close')
      if (!res.headersSent) res.writeHead(status)
      res.end()
    })
  })
  return server
}
