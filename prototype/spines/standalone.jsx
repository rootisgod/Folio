import { createRoot } from 'react-dom/client'
import '../style.css'
import { Guide } from './Guide.jsx'
import { setLanguage } from '../i18n.js'
import { readPreferences } from '../preferences.js'

setLanguage(readPreferences().language)
createRoot(document.getElementById('root')).render(<Guide />)
