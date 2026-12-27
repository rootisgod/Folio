import { createHash, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'

export function configuration(env, directory) {
  const read = (path) => readFileSync(resolve(directory, path), 'utf8')
  try {
    env = { ...parseEnv(read('.env')), ...env }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const host = env.FOLIO_HOST || '127.0.0.1'
  const port = Number(env.FOLIO_PORT || 4317)
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error('Set FOLIO_PORT to a port from 1 to 65535.')
  const data = resolve(directory, env.FOLIO_DATA_DIR || 'data')
  const origin = env.FOLIO_ORIGIN ? new URL(env.FOLIO_ORIGIN) : null
  if (origin && (origin.protocol !== 'https:' || origin.href !== origin.origin + '/')) {
    throw Error('FOLIO_ORIGIN must be a single HTTPS origin, for example https://folio.example.org.')
  }
  const cert = env.FOLIO_TLS_CERT
  const key = env.FOLIO_TLS_KEY
  if (!!cert !== !!key || (cert && !origin)) {
    throw Error('For built-in HTTPS set FOLIO_TLS_CERT, FOLIO_TLS_KEY and FOLIO_ORIGIN together.')
  }
  const tls = cert ? { cert: read(cert), key: read(key) } : null
  if (env.FOLIO_PASSWORD && env.FOLIO_PASSWORD_FILE) {
    throw Error('Set only one of FOLIO_PASSWORD and FOLIO_PASSWORD_FILE.')
  }
  const password = env.FOLIO_PASSWORD_FILE
    ? read(env.FOLIO_PASSWORD_FILE).replace(/\r?\n$/, '')
    : env.FOLIO_PASSWORD
  if (password !== undefined || host !== '127.0.0.1' || origin) {
    if (!password || password.trim().length < 12 || /[\r\n]/.test(password)) {
      throw Error(
        'Set FOLIO_PASSWORD or FOLIO_PASSWORD_FILE to a private password of at least 12 characters.'
      )
    }
  }
  return { host, port, data, origin, tls, password }
}

// Local addresses allow the unmodified launchers and Docker's loopback port mapping.
// For a private reverse proxy the operator explicitly names one HTTPS origin.
export function requestOrigin(req, { origin, tls }) {
  const host = req.headers.host?.toLowerCase()
  if (!tls && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return 'http://' + host
  if (origin && host === origin.host && (tls || req.headers['x-forwarded-proto'] === 'https')) {
    return origin.origin
  }
  return null
}

const digest = (value) => createHash('sha256').update(value).digest()
export function authentication(password) {
  if (!password) return () => true
  const expected = digest('Basic ' + Buffer.from('folio:' + password).toString('base64'))
  return (header) => !!header && timingSafeEqual(digest(header), expected)
}
