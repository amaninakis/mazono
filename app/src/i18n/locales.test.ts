import { describe, expect, it } from 'vitest'
import ar from './locales/ar.json'
import el from './locales/el.json'
import en from './locales/en.json'
import es from './locales/es.json'
import fr from './locales/fr.json'
import italian from './locales/it.json'
import pt from './locales/pt.json'
import tr from './locales/tr.json'

const OTHERS: [string, object][] = [
  ['el', el],
  ['es', es],
  ['it', italian],
  ['pt', pt],
  ['tr', tr],
  ['fr', fr],
  ['ar', ar],
]

function keys(tree: object, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]: [string, unknown]) =>
    value !== null && typeof value === 'object'
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

function texts(tree: object, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]: [string, unknown]) => {
    if (value !== null && typeof value === 'object') {
      return texts(value, `${prefix}${key}.`)
    }

    return typeof value === 'string' ? [[`${prefix}${key}`, value] as [string, string]] : []
  })
}

/** Plural forms (Arabic has six: zero, one, two, few, many, other), counted as one text. */
const PLURAL = /_(?:zero|one|two|few|many|other)$/

function pluralBase(key: string): string {
  return key.replace(PLURAL, '_other')
}

/** The {{names}} in a text, which the code fills in. */
function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)].map((match) => match[1] ?? '').sort()
}

describe('translations', () => {
  it.each(OTHERS)('%s has exactly the same texts as English', (_, other) => {
    expect(new Set(keys(other).map(pluralBase))).toEqual(new Set(keys(en).map(pluralBase)))
  })

  it.each(OTHERS)('%s fills in the same {{names}} as English', (_, other) => {
    const english = new Map(texts(en).map(([key, text]) => [pluralBase(key), text]))
    const different = texts(other).filter(([key, text]) => {
      const wanted = placeholders(english.get(pluralBase(key)) ?? '')
      const found = placeholders(text)
      // A plural form may leave the number out ("شجرتان" is "two trees").
      if (PLURAL.test(key)) {
        return found.some((name) => !wanted.includes(name))
      }

      return found.join() !== wanted.join()
    })

    expect(different.map(([key]) => key)).toEqual([])
  })

  it.each(OTHERS.filter(([code]) => code !== 'el'))(
    '%s uses curly apostrophes',
    (_, other) => {
      expect(
        texts(other)
          .filter(([, text]) => text.includes("'"))
          .map(([key]) => key),
      ).toEqual([])
    },
  )

  it('uses curly apostrophes and Greek words for kilos in Greek', () => {
    expect(
      texts(en)
        .filter(([, text]) => text.includes("'"))
        .map(([key]) => key),
    ).toEqual([])

    expect(
      texts(el)
        .filter(([, text]) => /\bkg\b/i.test(text.replaceAll(/\{\{[^}]*\}\}/g, '')))
        .map(([key]) => key),
    ).toEqual([])
  })
})
