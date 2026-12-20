import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export function findBrowser(bundled) {
  const candidates = [
    process.env.FOLIO_BROWSER,
    ...[process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]
      .filter(Boolean)
      .flatMap((dir) => [
        resolve(dir, 'Microsoft/Edge/Application/msedge.exe'),
        resolve(dir, 'Google/Chrome/Application/chrome.exe'),
      ]),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
    bundled,
  ]
  const browser = candidates.find((file) => file && existsSync(file))
  if (!browser) throw Error('Set FOLIO_BROWSER to the executable path of Edge, Chrome or Chromium.')
  return browser
}
