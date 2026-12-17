import type { Language, YieldFormat } from './types'

/*
 * How a new grove shows the olive oil yield, guessed in setup from where the grower is, the way
 * their mills say it: a ratio (1/4,3: kilos of olives for one of olive oil) in Greece, Cyprus,
 * Turkey, North Africa and the Middle East; a percent (23,2%) in Spain, Italy, Portugal, France
 * and elsewhere. The person setting up sees the guess and can change it; everyone can then pick
 * their own (core/displayChoices.ts). Turkey and Portugal need confirming by growers there.
 */

/** Countries whose mills give the yield as a ratio. */
const RATIO_COUNTRIES = new Set([
  'GR',
  'CY',
  'TR',
  'TN',
  'DZ',
  'MA',
  'EH',
  'LY',
  'EG',
  'SY',
  'LB',
  'JO',
  'PS',
  'IQ',

  'SA',
])

/**
 * Time zones that tell the country well enough (shared ones, like Asia/Jerusalem, are left
 * out).
 */
const RATIO_TIME_ZONES = new Set([
  'Europe/Athens',
  'Asia/Nicosia',
  'Asia/Famagusta',
  'Europe/Istanbul',

  'Africa/Tunis',
  'Africa/Algiers',
  'Africa/Casablanca',
  'Africa/El_Aaiun',
  'Africa/Tripoli',

  'Africa/Cairo',
  'Asia/Damascus',
  'Asia/Beirut',
  'Asia/Amman',
  'Asia/Gaza',
  'Asia/Hebron',

  'Asia/Baghdad',
  'Asia/Riyadh',
])
const PERCENT_TIME_ZONES = new Set([
  'Europe/Madrid',
  'Africa/Ceuta',
  'Atlantic/Canary',
  'Europe/Rome',

  'Europe/Lisbon',
  'Atlantic/Madeira',
  'Atlantic/Azores',

  'Europe/Paris',
])

/** Languages spoken mostly where mills use a ratio, for when nothing else tells. */
const RATIO_LANGUAGES = new Set<Language>(['el', 'tr', 'ar'])

/** The country in a browser language such as "el-GR" or "es-419"; undefined if none. */
function countryOf(browserLanguage: string): string | undefined {
  const region = browserLanguage.split(/[-_]/)[1]
  return region && /^[a-z]{2}$/i.test(region) ? region.toUpperCase() : undefined
}

export function guessYieldFormat(
  lang: Language,
  browserLanguages: readonly string[],
  timeZone?: string,
): YieldFormat {
  if (timeZone && RATIO_TIME_ZONES.has(timeZone)) {
    return 'ratio'
  }
  if (timeZone && PERCENT_TIME_ZONES.has(timeZone)) {
    return 'percent'
  }
  const country = browserLanguages.map(countryOf).find(Boolean)
  if (country) {
    return RATIO_COUNTRIES.has(country) ? 'ratio' : 'percent'
  }

  return RATIO_LANGUAGES.has(lang) ? 'ratio' : 'percent'
}
