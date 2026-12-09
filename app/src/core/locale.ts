import type { DateOrder } from './dates'
import type { DateFormat, DateOrderPref, FarmSettings, Language, NumberStyle } from './types'
import { localeDateOrder } from './dates'

/**
 * Locales that give each date and number style, per app language. Languages without a
 * locale for a style use their own (Greek is always "15/11/2026 · 1.234,5").
 */
const FORMATS: Record<Exclude<DateFormat, 'auto'>, Record<Language, string>> = {
  // 15/11/2026 · 1.234,5 (comma for decimals)
  GR: {
    en: 'en-DE',
    el: 'el-GR',
    es: 'es-ES',
    it: 'it-IT',
    pt: 'pt-PT',
    tr: 'tr-TR',
    fr: 'fr-FR',
    ar: 'ar-TN-u-nu-latn',
  },
  // 15/11/2026 · 1,234.5 (point for decimals)
  GB: {
    en: 'en-GB',
    el: 'el-GR',
    es: 'es-MX',
    it: 'it-CH',
    pt: 'pt-PT',
    tr: 'tr-TR',
    fr: 'fr-FR',
    ar: 'ar-u-nu-latn',
  },
  // 11/15/2026 · 1,234.5
  US: {
    en: 'en-US',
    el: 'el-GR',
    es: 'es-US',
    it: 'it-CH',
    pt: 'pt-PT',
    tr: 'tr-TR',
    fr: 'fr-FR',
    ar: 'ar-u-nu-latn',
  },
}

const GREEK_TIME_ZONES = ['Europe/Athens', 'Asia/Nicosia', 'Asia/Famagusta']

/**
 * Guess the date and number style. Browsers do not pass on the operating system's region
 * setting (e.g. macOS "English (US)" with region Greece), so besides the language list we
 * also look at the time zone.
 */
export function detectDateFormat(
  lang: Language,
  browserLanguages: readonly string[],
  timeZone?: string,
): Exclude<DateFormat, 'auto'> {
  if (lang !== 'en') {
    return 'GR'
  }
  const tags = browserLanguages.map((language) => language.toLowerCase())
  if (tags.some((tag) => tag.startsWith('el') || tag.endsWith('-gr') || tag.endsWith('-cy'))) {
    return 'GR'
  }
  if (timeZone && GREEK_TIME_ZONES.includes(timeZone)) {
    return 'GR'
  }
  const region = tags[0]?.split('-')[1]
  if (region === 'us') {
    return 'US'
  }

  return 'GB'
}

/** The locale used to format dates and numbers (text still follows the app language). */
export function formatLocaleFor(
  lang: Language,
  pref: DateFormat | undefined,
  browserLanguages: readonly string[],
  timeZone?: string,
): string {
  if (!pref || pref === 'auto') {
    const regional = regionalLocale(lang, browserLanguages)
    if (regional) {
      return regional
    }
  }
  const format: Exclude<DateFormat, 'auto'> =
    !pref || pref === 'auto' ? detectDateFormat(lang, browserLanguages, timeZone) : pref

  return FORMATS[format][lang]
}

/**
 * The browser's own locale for the app language, when it names a country: Spanish in
 * Argentina formats as es-AR, French in Tunisia as fr-TN. English and Greek keep the
 * detection above.
 */
function regionalLocale(lang: Language, browserLanguages: readonly string[]): string | null {
  if (lang === 'en' || lang === 'el') {
    return null
  }
  const tag = browserLanguages.find((language) =>
    language.toLowerCase().startsWith(`${lang}-`),
  )
  if (!tag) {
    return null
  }

  // Arabic keeps the digits 0-9, as in the Maghreb (typed numbers are read the same way).
  const wanted = lang === 'ar' ? `${tag}-u-nu-latn` : tag

  try {
    return Intl.NumberFormat.supportedLocalesOf([wanted])[0] ?? null
  } catch {
    return null
  }
}

export const LANGUAGE_CODES: readonly Language[] = [
  'en',
  'el',
  'es',
  'it',
  'pt',
  'tr',
  'fr',
  'ar',
]

/** The first of the browser's languages that the app has, else English. */
export function browserLanguage(browserLanguages: readonly string[]): Language {
  for (const tag of browserLanguages) {
    const code = tag.toLowerCase().split('-')[0]
    if (isLanguage(code)) {
      return code
    }
  }

  return 'en'
}

/** Currencies offered for money, most used by olive growers first. */
export const CURRENCIES = [
  'EUR',
  'TRY',
  'TND',
  'MAD',
  'DZD',
  'EGP',
  'USD',
  'GBP',
  'AUD',
  'ARS',
  'CLP',
  'BRL',
  'ZAR',
] as const

const CURRENCY_BY_REGION: Record<string, string> = {
  tr: 'TRY',
  tn: 'TND',
  ma: 'MAD',
  dz: 'DZD',
  eg: 'EGP',
  us: 'USD',
  gb: 'GBP',
  au: 'AUD',
  ar: 'ARS',
  cl: 'CLP',
  br: 'BRL',
  za: 'ZAR',
}

const CURRENCY_BY_TIME_ZONE: Record<string, string> = {
  'Europe/Istanbul': 'TRY',
  'Africa/Tunis': 'TND',
  'Africa/Casablanca': 'MAD',
  'Africa/Algiers': 'DZD',
  'Africa/Cairo': 'EGP',
  'Europe/London': 'GBP',
  'America/Argentina/Buenos_Aires': 'ARS',
  'America/Santiago': 'CLP',
  'America/Sao_Paulo': 'BRL',
  'Africa/Johannesburg': 'ZAR',
}

/**
 * A first guess at the grove's currency, offered in setup: from the time zone, else the
 * browser's country, else Turkish lira for Turkish, else euros.
 */
export function guessCurrency(
  lang: Language,
  browserLanguages: readonly string[],
  timeZone?: string,
): string {
  if (timeZone && CURRENCY_BY_TIME_ZONE[timeZone]) {
    return CURRENCY_BY_TIME_ZONE[timeZone]
  }
  if (timeZone?.startsWith('Australia/')) {
    return 'AUD'
  }
  if (timeZone?.startsWith('Europe/')) {
    return 'EUR'
  }
  const region = browserLanguages[0]?.toLowerCase().split('-')[1]
  if (region && CURRENCY_BY_REGION[region]) {
    return CURRENCY_BY_REGION[region]
  }

  return { tr: 'TRY', ar: 'TND' }[lang as string] ?? 'EUR'
}

function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGE_CODES as readonly string[]).includes(value)
}

/**
 * The app language: what was chosen on this phone, else the grove's language (a starting
 * point for a new phone), else the browser's.
 */
export function pickLanguage(
  chosen: unknown,
  grove: Language | undefined,
  browser: Language,
): Language {
  if (isLanguage(chosen)) {
    return chosen
  }

  return grove ?? browser
}

/**
 * The number and date styles of a grove: its own choices, or for a grove set up before they
 * were separate, what its old combined choice meant (Greek: 1.234,5 and 15/11/2026; British:
 * 1,234.5 and 15/11/2026; American: 1,234.5 and 11/15/2026).
 */
export function formatChoices(
  settings: Pick<FarmSettings, 'dateFormat' | 'numberStyle' | 'dateOrder'> | undefined,
): { numberStyle: NumberStyle; dateOrder: DateOrderPref } {
  const old = settings?.dateFormat ?? 'auto'
  const oldNumbers: Record<DateFormat, NumberStyle> = {
    auto: 'auto',
    GR: 'comma',
    GB: 'point',
    US: 'point',
  }
  const oldDates: Record<DateFormat, DateOrderPref> = {
    auto: 'auto',
    GR: 'dmy',
    GB: 'dmy',
    US: 'mdy',
  }

  return {
    numberStyle: settings?.numberStyle ?? oldNumbers[old],
    dateOrder: settings?.dateOrder ?? oldDates[old],
  }
}

/**
 * Locales that write numbers each way (numbers have no words, so any language can use them).
 */
const NUMBER_LOCALES: Record<Exclude<NumberStyle, 'auto'>, string> = {
  comma: 'de-DE',
  point: 'en-US',
  space: 'fr-FR',
}

/** The thousands and decimal signs of a locale, e.g. ['.', ','] for el-GR. */
function separators(locale: string): [string, string] {
  const parts = new Intl.NumberFormat(locale).formatToParts(1234567.5)

  return [
    parts.find((part) => part.type === 'group')?.value ?? '',
    parts.find((part) => part.type === 'decimal')?.value ?? '.',
  ]
}

/** Which style a locale writes numbers in. */
export function localeNumberStyle(locale: string): Exclude<NumberStyle, 'auto'> {
  const [group, decimal] = separators(locale)
  if (decimal === '.') {
    return 'point'
  }

  return /\s/u.test(group) ? 'space' : 'comma'
}

/**
 * The locale to write numbers with: the language's own when it already writes them the chosen
 * way (Greek with 1.234,5 stays Greek, so percentages read "23,2%"), else one that does.
 */
export function numberLocaleFor(
  lang: Language,
  style: NumberStyle,
  browserLanguages: readonly string[],
  timeZone?: string,
): string {
  const own = formatLocaleFor(lang, 'auto', browserLanguages, timeZone)
  if (style === 'auto' || localeNumberStyle(own) === style) {
    return own
  }

  return NUMBER_LOCALES[style]
}

/** English locales that write dates each way, month names included ("Nov 15, 2026"). */
const ENGLISH_DATES: Record<DateOrder, string> = { dmy: 'en-GB', mdy: 'en-US', ymd: 'en-CA' }

/**
 * The locale for dates with month and day names: the language's own (English follows the
 * chosen order, "15 Nov" or "Nov 15"). Numeric dates follow the chosen order in any language
 * (`numericDate`).
 */
export function dateLocaleFor(
  lang: Language,
  order: DateOrderPref,
  browserLanguages: readonly string[],
  timeZone?: string,
): string {
  if (lang === 'en' && order !== 'auto') {
    return ENGLISH_DATES[order]
  }

  return formatLocaleFor(lang, 'auto', browserLanguages, timeZone)
}

/** The order numeric dates are written in: the chosen one, or the date locale's own. */
export function resolvedDateOrder(order: DateOrderPref, dateLocale: string): DateOrder {
  return order === 'auto' ? localeDateOrder(dateLocale) : order
}
