import { languageCode } from './languages.js'
import { shelfDefinitions } from './smart.js'

// Older backups omit some settings. Use the same defaults for a new browser,
// a new server and a restored library. Keep the original shelf identifiers.
export function workspaceFrom(preferences = {}) {
  return {
    styles: {},
    desk: [],
    zoom: 0.9,
    covers: true,
    coverSpines: true,
    target: 'web',
    layout: 'A',
    ...preferences,
    projects: shelfDefinitions(preferences.projects ?? []),
    appearance: ['light', 'dark'].includes(preferences.appearance) ? preferences.appearance : 'system',
    language: languageCode(preferences.language),
  }
}
