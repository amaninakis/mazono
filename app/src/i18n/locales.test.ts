import { describe, expect, it } from 'vitest'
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

/** The {{names}} in a text, which the code fills in. */
function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)].map((match) => match[1] ?? '').sort()
}

describe('translations', () => {
  it.each(OTHERS)('%s has exactly the same keys as English', (_, other) => {
    expect(keys(other).sort()).toEqual(keys(en).sort())
  })

  it.each(OTHERS)('%s fills in the same {{names}} as English', (_, other) => {
    const english = new Map(texts(en))
    const different = texts(other).filter(
      ([key, text]) =>
        placeholders(text).join() !== placeholders(english.get(key) ?? '').join(),
    )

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
