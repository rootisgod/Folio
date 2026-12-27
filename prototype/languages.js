// Native names keep the language picker usable even after an accidental switch.
export const languages = {
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
  fr: 'Français',
  pt: 'Português',
  it: 'Italiano',
  nl: 'Nederlands',
  ko: '한국어',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
}

export const validLanguage = (code) => typeof code === 'string' && Object.hasOwn(languages, code)
export const languageCode = (code) => (validLanguage(code) ? code : 'en')
export const localeFor = (code) => ({ en: 'en-GB', pt: 'pt-BR' })[languageCode(code)] || languageCode(code)

// Mark a stable app label for translation when it reaches the interface.
export const msg = (text) => text
