import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { MoonStar, Sun } from 'lucide-react'
import { colourScheme, profile, readPreferences, systemDark } from './preferences.js'
import { useLibrary } from './ui.jsx'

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
  const label = 'Switch to ' + next + ' mode'
  function toggle() {
    if (library) return library.modify({ appearance: next })
    setGuideChoice(next)
    try {
      localStorage.setItem(profile, JSON.stringify({ appearance: next }))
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
