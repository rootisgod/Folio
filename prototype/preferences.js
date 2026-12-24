export const profile = document.documentElement.dataset.profile
export function readPreferences() {
  try {
    return JSON.parse(localStorage.getItem(profile)) || {}
  } catch {
    return {}
  }
}

export const systemDark = matchMedia('(prefers-color-scheme: dark)')
export function colourScheme(appearance) {
  if (appearance === 'dark' || appearance === 'light') return appearance
  return systemDark.matches ? 'dark' : 'light'
}
