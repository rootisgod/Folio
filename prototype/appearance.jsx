import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { Languages, MoonStar, Sun } from 'lucide-react'
import { colourScheme, profile, readPreferences, systemDark } from './preferences.js'
import { useLibrary } from './ui.jsx'
import { languages } from './languages.js'
import { setLanguage, t } from './i18n.js'

export function Version() {
  return <span className="folio-version">Folio v{document.documentElement.dataset.version}</span>
}

export function LanguagePicker({ compact = false, guideLanguage, onGuideChange }) {
  const library = useLibrary()
  const current = library?.workspace.language ?? guideLanguage
  const label = t('Interface language')
  function change(event) {
    const language = setLanguage(event.target.value)
    if (library) return library.modify({ language })
    onGuideChange(language)
    try {
      localStorage.setItem(profile, JSON.stringify({ ...readPreferences(), language }))
    } catch {
      // The standalone guide still works with storage disabled.
    }
  }
  return (
    <label className={compact ? 'language-picker compact' : 'setting language-picker'}>
      {compact ? <Languages aria-hidden="true" /> : <span>{label}</span>}
      <select aria-label={label} value={current} onChange={change}>
        {Object.entries(languages).map(([code, name]) => (
          <option key={code} lang={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

function subscribe(update) {
  systemDark.addEventListener('change', update)
  return () => systemDark.removeEventListener('change', update)
}

// One switch is mounted in each view, including the separate, library-free guide.
export function AppearanceButton() {
  const library = useLibrary()
  const [guideChoice, setGuideChoice] = useState(() => (library ? undefined : readPreferences().appearance))
  const choice = library ? library.workspace.appearance : guideChoice
  const theme = useSyncExternalStore(subscribe, () => colourScheme(choice))
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const next = theme === 'dark' ? 'light' : 'dark'
  const label = next === 'dark' ? t('Switch to dark mode') : t('Switch to light mode')
  function toggle() {
    if (library) return library.modify({ appearance: next })
    setGuideChoice(next)
    try {
      localStorage.setItem(profile, JSON.stringify({ ...readPreferences(), appearance: next }))
    } catch {
      // The offline guide can still switch colours with storage disabled.
    }
  }
  return (
    <button
      type="button"
      className="icon-btn appearance-button"
      title={label}
      aria-label={label}
      onClick={toggle}
    >
      {next === 'dark' ? <MoonStar /> : <Sun />}
    </button>
  )
}
