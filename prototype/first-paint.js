// Run before the stylesheet, embedded catalogue and main script arrive.
import { colourScheme, readPreferences } from './preferences.js'

document.documentElement.dataset.theme = colourScheme(readPreferences().appearance)
