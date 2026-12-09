import type { Extraction, Language, TaskEntry, Unit } from './types'
import ar from '../i18n/locales/ar.json'
import el from '../i18n/locales/el.json'
import en from '../i18n/locales/en.json'
import es from '../i18n/locales/es.json'
import fr from '../i18n/locales/fr.json'
import it from '../i18n/locales/it.json'
import pt from '../i18n/locales/pt.json'
import tr from '../i18n/locales/tr.json'

/** The language whose rules make plurals of names in Latin letters (set with the app's). */
let pluralLanguage: Language = 'en'

export function setPluralLanguage(language: Language) {
  pluralLanguage = language
}

const ROMANCE: Partial<
  Record<Language, { joining: Set<string>; plural: (word: string) => string }>
> = {
  es: { joining: new Set(['de', 'del', 'con', 'para', 'sin', 'a']), plural: spanishPlural },
  pt: {
    joining: new Set(['de', 'da', 'do', 'com', 'para', 'sem', 'a']),
    plural: portuguesePlural,
  },
  fr: {
    joining: new Set(['de', 'du', 'des', 'à', 'avec', 'pour', 'sans']),
    plural: frenchPlural,
  },
  it: {
    joining: new Set(['di', 'da', 'del', 'della', 'con', 'per', 'senza', 'a']),
    plural: italianPlural,
  },
}

/**
 * Unit name for an amount: the plural form for amounts above one ("8,5 τσουβάλια"),
 * the singular otherwise ("1 τσουβάλι", "0,5 τσουβάλι").
 */
export function unitLabel(
  unit: Pick<Unit, 'name' | 'pluralName'> | undefined,
  amount: number,
): string {
  if (!unit) {
    return '?'
  }

  return amount > 1 ? unitPlural(unit) : unit.name
}

/** The plural of a unit: the one saved with it (older units), or made from its name. */
export function unitPlural(unit: Pick<Unit, 'name' | 'pluralName'>): string {
  return unit.pluralName || pluralOf(unit.name)
}

const GREEK_LETTER = /[\u0370-\u03FF\u1F00-\u1FFF]/
const GREEK_JOINING_WORDS = new Set([
  'με',
  'για',
  'από',
  'σε',
  'του',
  'της',
  'των',
  'το',
  'τα',
  'και',
  'χωρίς',
])

/**
 * The plural of a unit name, so nobody has to type it. Greek words follow the endings of
 * Greek nouns and adjectives, word by word up to a joining word ("Μισό τσουβάλι" → "Μισά
 * τσουβάλια", "Κάσα με λαβές" → "Κάσες με λαβές"). A name in Latin letters follows the app
 * language: Spanish, Italian, Portuguese and French change each word up to a joining word
 * ("Saco grande" → "Sacos grandes", "Cassa di legno" → "Casse di legno"), English the last
 * word ("Pallet bin" → "Pallet bins"), Turkish and Arabic none (Turkish takes the singular
 * after a number: "5 çuval"; Arabic plurals cannot be guessed, so the name stays as typed).
 * Words it cannot tell stay as they are.
 */
export function pluralOf(name: string, language: Language = pluralLanguage): string {
  const trimmed = name.trim()
  if (!trimmed) {
    return trimmed
  }
  if (GREEK_LETTER.test(trimmed)) {
    return byWord(trimmed, GREEK_JOINING_WORDS, greekPlural)
  }
  const romance = ROMANCE[language]
  if (romance) {
    return byWord(trimmed, romance.joining, (word) => keepCase(word, romance.plural))
  }
  if (language === 'tr' || language === 'ar') {
    return trimmed
  }
  const words = trimmed.split(/\s+/)
  words[words.length - 1] = englishPlural(words.at(-1)!)

  return words.join(' ')
}

/** Every word up to the first joining word ("de", "με"…) made plural. */
function byWord(name: string, joining: Set<string>, plural: (word: string) => string): string {
  const words = name.split(/\s+/)
  const stop = words.findIndex((word, index) => index > 0 && joining.has(word.toLowerCase()))
  const end = stop === -1 ? words.length : stop

  return words.map((word, index) => (index < end ? plural(word) : word)).join(' ')
}

/** Applies a lower-case rule, keeping a name written in capitals in capitals. */
function keepCase(word: string, rule: (lower: string) => string): string {
  if (!/\p{L}$/u.test(word)) {
    return word
  }
  const upper = word === word.toUpperCase() && word.length > 1
  const lower = word.toLowerCase()
  const plural = rule(lower)
  if (upper) {
    return plural.toUpperCase()
  }

  return word.slice(0, 1) + plural.slice(1)
}

function spanishPlural(word: string): string {
  if (/[aeiouáéó]$/.test(word)) {
    return `${word}s`
  }
  if (word.endsWith('z')) {
    return `${word.slice(0, -1)}ces`
  }
  if (/[sx]$/.test(word)) {
    return word
  }
  const unaccented = word.replace(
    /([áéíóú])([nsl])$/,
    (_, vowel: string, last: string) => `${vowel.normalize('NFD')[0]}${last}`,
  )

  return `${unaccented}es`
}

function portuguesePlural(word: string): string {
  if (word.endsWith('ão')) {
    return `${word.slice(0, -2)}ões`
  }
  if (word.endsWith('m')) {
    return `${word.slice(0, -1)}ns`
  }
  if (/[aeiou]l$/.test(word)) {
    return `${word.slice(0, -1)}is`
  }
  if (/[rz]$/.test(word)) {
    return `${word}es`
  }
  if (word.endsWith('s')) {
    return word
  }

  return `${word}s`
}

function frenchPlural(word: string): string {
  if (/[sxz]$/.test(word)) {
    return word
  }
  if (/(?:eau|eu)$/.test(word)) {
    return `${word}x`
  }
  if (word.endsWith('al')) {
    return `${word.slice(0, -2)}aux`
  }

  return `${word}s`
}

function italianPlural(word: string): string {
  if (/(?:ca|ga)$/.test(word)) {
    return `${word.slice(0, -1)}he`
  }
  if (word.endsWith('io')) {
    return `${word.slice(0, -1)}`
  }
  if (/(?:cco|gg?o)$/.test(word)) {
    return `${word.slice(0, -1)}hi`
  }
  if (word.endsWith('a')) {
    return `${word.slice(0, -1)}e`
  }
  if (/[oe]$/.test(word)) {
    return `${word.slice(0, -1)}i`
  }

  return word
}

/**
 * Greek endings, longest first: [singular ending, plural ending]. Covers neuter nouns and
 * adjectives (τσουβάλι, σακί, τελάρο, μισό, κιβώτιο, δέμα, δίχτυ), masculine (κάδος, κουβάς,
 * τενεκές) and feminine (κάσα, σακούλα).
 */
const GREEK_ENDINGS: [string, string][] = [
  ['μα', 'ματα'],
  ['άς', 'άδες'],
  ['ές', 'έδες'],
  ['ούς', 'ούδες'],
  ['ής', 'ήδες'],
  ['ός', 'οί'],
  ['ος', 'οι'],
  ['ας', 'ες'],
  ['ης', 'ες'],
  ['ί', 'ιά'],
  ['ι', 'ια'],
  ['ό', 'ά'],
  ['ο', 'α'],
  ['ά', 'ές'],
  ['α', 'ες'],
  ['ή', 'ές'],
  ['η', 'ες'],
  ['υ', 'υα'],
]

function greekPlural(word: string): string {
  if (!GREEK_LETTER.test(word)) {
    return word
  }
  const upper = word === word.toUpperCase() && word.length > 1
  const lower = word.toLowerCase().replace(/σ$/, 'ς')
  for (const [singular, plural] of GREEK_ENDINGS) {
    if (lower.endsWith(singular)) {
      const result = word.slice(0, word.length - singular.length) + plural
      return upper ? result.toUpperCase() : result
    }
  }

  return word
}

function englishPlural(word: string): string {
  if (!/[a-z]$/i.test(word)) {
    return word
  }
  const upper = word === word.toUpperCase() && word.length > 1
  const lower = word.toLowerCase()
  let plural: string
  if (/(?:[sxz]|ch|sh)$/.test(lower)) {
    plural = `${word}es`
  } else if (/[^aeiou]y$/.test(lower)) {
    plural = `${word.slice(0, -1)}ies`
  } else {
    plural = `${word}s`
  }

  return upper ? plural.toUpperCase() : plural
}

/** Whether any work or pressing (not deleted) uses the unit: then it can only be archived. */
export function unitInUse(
  unitId: string,
  entries: Pick<TaskEntry, 'quantities' | 'deletedAt'>[],
  extractions: Pick<Extraction, 'allocations' | 'deletedAt'>[],
): boolean {
  return (
    entries.some(
      (entry) =>
        !entry.deletedAt && entry.quantities?.some((quantity) => quantity.unitId === unitId),
    ) ||
    extractions.some(
      (extraction) =>
        !extraction.deletedAt &&
        extraction.allocations.some((allocation) =>
          allocation.quantities.some((quantity) => quantity.unitId === unitId),
        ),
    )
  )
}

/**
 * Plural for a unit created from a preset, in any shipped language ("Τσουβάλι" → "Τσουβάλια").
 */
export function presetPlural(name: string): string | undefined {
  for (const lang of [en, el, es, it, pt, tr, fr, ar]) {
    for (const [key, singular] of Object.entries(lang.unitPreset)) {
      if (singular.toLowerCase() === name.trim().toLowerCase()) {
        return (lang.unitPresetPlural as Record<string, string>)[key]
      }
    }
  }

  return undefined
}

/**
 * A unit's name inside a sentence: "Τσουβάλια" reads "τσουβάλια", but names written in
 * capitals ("BIG BAG") stay as they are.
 */
export function inSentence(name: string): string {
  const [first, second] = [...name]
  if (!first || !second || second !== second.toLocaleLowerCase()) {
    return name
  }

  return first.toLocaleLowerCase() + name.slice(first.length)
}
