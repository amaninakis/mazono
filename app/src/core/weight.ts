import type { WeightUnit } from './types'

/** One pound in kilos (exact, by definition). */
export const KG_PER_LB = 0.45359237

/** A weight saved in kilos, in the unit shown (kilos or pounds). */
export function shownWeight(kg: number, unit: WeightUnit | undefined): number {
  return unit === 'lb' ? kg / KG_PER_LB : kg
}

/** A weight typed in the unit shown, back in kilos for saving. */
export function savedWeight(value: number, unit: WeightUnit | undefined): number {
  return unit === 'lb' ? value * KG_PER_LB : value
}

/** Kilos rounded to grams and below, so 100 lb typed is saved without float noise. */
export function roundKg(kg: number): number {
  return Math.round(kg * 1e6) / 1e6
}

/** A price per kilo as a price per unit shown (per pound is less). */
export function shownPrice(perKg: number, unit: WeightUnit | undefined): number {
  return unit === 'lb' ? perKg * KG_PER_LB : perKg
}

/** A price typed per unit shown, back per kilo for saving. */
export function savedPrice(value: number, unit: WeightUnit | undefined): number {
  return unit === 'lb' ? value / KG_PER_LB : value
}

const POUND_TIME_ZONES = new Set([
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Phoenix',
  'America/Anchorage',
  'America/Detroit',
  'America/Boise',
  'Pacific/Honolulu',
])

/**
 * Pounds for growers in the United States (the only olive country that weighs in pounds),
 * kilos everywhere else, even for English from Britain or Australia.
 */
export function guessWeightUnit(
  browserLanguages: readonly string[],
  timeZone?: string,
): WeightUnit {
  if (timeZone) {
    return POUND_TIME_ZONES.has(timeZone) || timeZone.startsWith('America/Indiana')
      ? 'lb'
      : 'kg'
  }

  return browserLanguages[0]?.toLowerCase().endsWith('-us') ? 'lb' : 'kg'
}

/**
 * Words for kilos, per app language, and what they become in pounds. Applied to every text
 * when the grove weighs in pounds, so "12 kg sold" reads "12 lb sold" (the numbers are
 * converted where they are shown).
 */
const POUND_WORDS: Record<string, [RegExp, string][]> = {
  en: [
    [/\bkg\b/g, 'lb'],
    [/\bKg\b/g, 'Lb'],
    [/\bkilos\b/g, 'pounds'],
    [/\bKilos\b/g, 'Pounds'],
    [/\bkilo\b/g, 'pound'],
  ],
  el: [
    [/κιλά/g, 'λίβρες'],
    [/Κιλά/g, 'Λίβρες'],
    [/κιλό/g, 'λίβρα'],
  ],
  es: [
    [/\bkg\b/g, 'lb'],
    [/\bKg\b/g, 'Lb'],
    [/\bkilos\b/g, 'libras'],
    [/\bKilos\b/g, 'Libras'],
    [/\bkilo\b/g, 'libra'],
  ],
  it: [
    [/\bkg\b/g, 'lb'],
    [/\bKg\b/g, 'Lb'],
    [/\bchili\b/g, 'libbre'],
    [/\bChili\b/g, 'Libbre'],
    [/\bchilo\b/g, 'libbra'],
  ],
  pt: [
    [/\bkg\b/g, 'lb'],
    [/\bKg\b/g, 'Lb'],
    [/\bquilos\b/g, 'libras'],
    [/\bQuilos\b/g, 'Libras'],
    [/\bquilo\b/g, 'libra'],
  ],
  tr: [
    [/\bkg\b/g, 'lb'],
    [/\bKg\b/g, 'Lb'],
    [/kilosunu/g, 'libresini'],
    [/kilosu/g, 'libresi'],
    [/kiloyu/g, 'libreyi'],
    [/\bKilo\b/g, 'Libre'],
    [/\bkilo\b/g, 'libre'],
  ],
  fr: [
    [/\bkg\b/g, 'lb'],
    [/\bKg\b/g, 'Lb'],
    [/\bkilos\b/g, 'livres'],
    [/\bKilos\b/g, 'Livres'],
    [/\bkilo\b/g, 'livre'],
  ],
  ar: [
    [/كيلوغرامات/g, 'أرطال'],
    [/كيلوغرامًا/g, 'رطلًا'],
    [/كيلوغرام/g, 'رطل'],
    [/كغ/g, 'رطل'],
  ],
}

/**
 * Texts that keep kilos: comparisons with things weighed in kilos (a 17-kilo tin), and the
 * choice between kilos and pounds itself.
 */
const KEEP_KILOS = /^(?:compare\.(?:ref\.|note$)|(?:settings|setup)\.weight)/

/** A translated text with kilos said as pounds, in the given language. */
export function inPounds(text: string, language: string, key = ''): string {
  if (KEEP_KILOS.test(key)) {
    return text
  }
  let result = text
  for (const [pattern, word] of POUND_WORDS[language] ?? POUND_WORDS.en) {
    result = result.replace(pattern, word)
  }

  return result
}
