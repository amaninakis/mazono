import type { DateFormat, Language } from '../core/types'
import i18n from 'i18next'
import { computed, ref } from 'vue'
import { browserLanguage, formatLocaleFor, pickLanguage } from '../core/locale'
import { STORE_NAME } from '../core/names'
import { setPluralLanguage } from '../core/units'
import ar from './locales/ar.json'
import el from './locales/el.json'
import en from './locales/en.json'
import es from './locales/es.json'
import fr from './locales/fr.json'
import it from './locales/it.json'
import pt from './locales/pt.json'
import tr from './locales/tr.json'

/**
 * To add a language: copy locales/en.json to locales/<code>.json, translate the values,
 * import it here and add it to LANGUAGES.
 */
export const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'el', label: 'Ελληνικά' },
  { code: 'es', label: 'Español' },
  { code: 'it', label: 'Italiano' },
  { code: 'pt', label: 'Português' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'fr', label: 'Français' },
  { code: 'ar', label: 'العربية' },
]

export function deviceLanguage(): Language {
  if (typeof navigator === 'undefined') {
    return 'en'
  }

  return browserLanguage(
    navigator.languages?.length ? navigator.languages : [navigator.language],
  )
}

const CHOSEN_KEY = `${STORE_NAME}.language`

/** The language chosen on this phone, if any (kept when signing out). */
export function chosenLanguage(): string | null {
  try {
    return localStorage.getItem(CHOSEN_KEY)
  } catch {
    return null // storage blocked (e.g. some private modes)
  }
}

void i18n.init({
  resources: {
    en: { translation: en },
    el: { translation: el },
    es: { translation: es },
    it: { translation: it },
    pt: { translation: pt },
    tr: { translation: tr },
    fr: { translation: fr },
    ar: { translation: ar },
  },
  lng: pickLanguage(chosenLanguage(), undefined, deviceLanguage()),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

/** Current language as a Vue ref, for number and date formatting. */
export const locale = ref<string>(i18n.language)
i18n.on('languageChanged', (lng) => {
  locale.value = lng
  setPluralLanguage(lng as Language)
})
setPluralLanguage(i18n.language as Language)

/** The farm's date and number style setting ('auto' = detect). */
export const dateFormatPref = ref<DateFormat>('auto')

/** The grove's currency, e.g. 'EUR'. */
export const currencyPref = ref('EUR')

/** Locale for formatting dates and numbers. Text follows `locale`, formats follow this. */
export const formatLocale = computed(() =>
  formatLocaleFor(
    locale.value as Language,
    dateFormatPref.value,
    typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [],
    new Intl.DateTimeFormat().resolvedOptions().timeZone,
  ),
)

export function setLanguage(lng: Language) {
  void i18n.changeLanguage(lng)
  document.documentElement.lang = lng
  document.documentElement.dir = lng === 'ar' ? 'rtl' : 'ltr'
}

/** Someone picked a language: use it and remember it on this phone. */
export function chooseLanguage(lng: Language) {
  try {
    localStorage.setItem(CHOSEN_KEY, lng)
  } catch {
    // Not remembered, but still used until the app is closed.
  }
  setLanguage(lng)
}

export default i18n
