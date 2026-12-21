import type { Language } from './types'
import { BUILTIN_CATEGORIES, BUILTIN_CHARGES } from './defaults'

/*
 * What a new grove starts with that depends on where the grower is. In Greece and Cyprus mills
 * also keep olive oil for the bug spraying («δακοκτονία») and for VAT, and flat-rate farmers
 * get a VAT refund as income; elsewhere a grove starts with the mill's fee only and no VAT
 * refund. Anything can be added or archived later in Settings.
 */

export interface RegionDefaults {
  charges: readonly (typeof BUILTIN_CHARGES)[number][]
  incomeCategories: readonly (typeof BUILTIN_CATEGORIES)['income'][number][]
}

const GREEK_TIME_ZONES = new Set(['Europe/Athens', 'Asia/Nicosia', 'Asia/Famagusta'])
const GREEK_COUNTRIES = new Set(['GR', 'CY'])

/** The country in a browser language such as "el-GR"; undefined if none. */
function countryOf(browserLanguage: string): string | undefined {
  const region = browserLanguage.split(/[-_]/)[1]
  return region && /^[a-z]{2}$/i.test(region) ? region.toUpperCase() : undefined
}

/**
 * Whether the grove is likely in Greece or Cyprus: any sign is enough (the time zone, the
 * browser's region, or Greek as the app's language), since a missing charge is harder to
 * notice than one too many.
 */
export function greekPractice(
  lang: Language,
  browserLanguages: readonly string[],
  timeZone?: string,
): boolean {
  if (timeZone && GREEK_TIME_ZONES.has(timeZone)) {
    return true
  }
  if (browserLanguages.some((language) => GREEK_COUNTRIES.has(countryOf(language) ?? ''))) {
    return true
  }

  return lang === 'el'
}

export function regionDefaults(greek: boolean): RegionDefaults {
  if (greek) {
    return { charges: BUILTIN_CHARGES, incomeCategories: BUILTIN_CATEGORIES.income }
  }

  return {
    charges: ['millFee'],
    incomeCategories: BUILTIN_CATEGORIES.income.filter((category) => category !== 'vatRefund'),
  }
}
