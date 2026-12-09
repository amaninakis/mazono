import { describe, expect, it } from 'vitest'
import el from './locales/el.json'
import en from './locales/en.json'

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
  it('Greek has exactly the same keys as English', () => {
    expect(keys(el).sort()).toEqual(keys(en).sort())
  })

  it('fills in the same {{names}} in both languages', () => {
    const english = new Map(texts(en))
    const different = texts(el).filter(
      ([key, greek]) =>
        placeholders(greek).join() !== placeholders(english.get(key) ?? '').join(),
    )

    expect(different.map(([key]) => key)).toEqual([])
  })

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
