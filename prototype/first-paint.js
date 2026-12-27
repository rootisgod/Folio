// Run before the stylesheet, embedded catalogue and main script arrive.
import { colourScheme, readPreferences } from './preferences.js'
import { localeFor } from './languages.js'

const preferences = readPreferences()
document.documentElement.dataset.theme = colourScheme(preferences.appearance)
document.documentElement.lang = localeFor(preferences.language)
