import type {
  DateOrderPref,
  Language,
  NumberStyle,
  WeightUnit,
  YieldFormat,
} from '../core/types'
import i18n from 'i18next'
import { computed, ref, watch } from 'vue'
import {
  browserLanguage,
  dateLocaleFor,
  numberLocaleFor,
  pickLanguage,
  resolvedDateOrder,
} from '../core/locale'
import { STORE_NAME } from '../core/names'
import { setPluralLanguage } from '../core/units'
import { inPounds, savedPrice, savedWeight, shownPrice, shownWeight } from '../core/weight'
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

/** Kilos or pounds on screen (the grove's setting). Weights are always saved in kilos. */
export const weightPref = ref<WeightUnit>('kg')

i18n.use({
  type: 'postProcessor',
  name: 'weight',
  process(
    value: string,
    key: string | string[],
    _options: unknown,
    translator: { language?: string },
  ) {
    if (weightPref.value !== 'lb') {
      return value
    }

    return inPounds(
      value,
      translator.language ?? 'en',
      Array.isArray(key) ? (key[0] ?? '') : key,
    )
  },
})

void i18n.init({
  postProcess: ['weight'],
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

/**
 * How this phone writes numbers, dates ('auto' = detect) and the olive oil yield: the phone's
 * own choice, else the grove's (core/displayChoices.ts, set in App.vue).
 */
export const numberStylePref = ref<NumberStyle>('auto')
export const dateOrderPref = ref<DateOrderPref>('auto')
export const yieldFormatPref = ref<YieldFormat>('ratio')

/** Texts are redrawn when the weight unit changes (kg → lb in every text). */
watch(weightPref, () => i18n.emit('loaded', {}))

/** A weight saved in kilos, in the unit shown. */
export function showKg(kg: number): number {
  return shownWeight(kg, weightPref.value)
}

/** A weight typed in the unit shown, in kilos. */
export function saveKg(value: number): number {
  return savedWeight(value, weightPref.value)
}

/** A price per kilo, per unit shown. */
export function showPerKg(perKg: number): number {
  return shownPrice(perKg, weightPref.value)
}

/** A price typed per unit shown, per kilo. */
export function savePerKg(value: number): number {
  return savedPrice(value, weightPref.value)
}

/** The grove's currency, e.g. 'EUR'. */
export const currencyPref = ref('EUR')

function browserLanguages(): readonly string[] {
  return typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : []
}

function timeZone() {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** Locale for writing numbers (1.234,5 or 1,234.5…). Text follows `locale`, numbers this. */
export const formatLocale = computed(() =>
  numberLocaleFor(
    locale.value as Language,
    numberStylePref.value,
    browserLanguages(),
    timeZone(),
  ),
)

/** Locale for dates with month and day names, in the app language. */
export const dateLocale = computed(() =>
  dateLocaleFor(locale.value as Language, dateOrderPref.value, browserLanguages(), timeZone()),
)

/** The order numeric dates are written and typed in: 15/11/2026, 11/15/2026 or 2026-11-15. */
export const dateOrder = computed(() =>
  resolvedDateOrder(dateOrderPref.value, dateLocale.value),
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
