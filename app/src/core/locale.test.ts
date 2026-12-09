import { describe, expect, it } from 'vitest'
import { isCompleteTypedDate, numericDate, parseTypedDate } from './dates'
import {
  browserLanguage,
  dateLocaleFor,
  detectDateFormat,
  formatChoices,
  formatLocaleFor,
  numberLocaleFor,
  pickLanguage,
  resolvedDateOrder,
} from './locale'

function fmt(loc: string) {
  return `${new Intl.DateTimeFormat(loc).format(new Date(2026, 10, 15))} ${new Intl.NumberFormat(loc).format(1234.5)}`
}

describe('date and number format', () => {
  it('English on a Mac set to region Greece: detected from the time zone', () => {
    // macOS en_US@rg=grzzzz: the browser only reports en-US
    expect(detectDateFormat('en', ['en-US'], 'Europe/Athens')).toBe('GR')
    expect(fmt(formatLocaleFor('en', 'auto', ['en-US'], 'Europe/Athens'))).toBe(
      '15/11/2026 1.234,5',
    )
  })

  it('detects from the language list', () => {
    expect(detectDateFormat('en', ['en-US', 'el-GR'], 'UTC')).toBe('GR')
    expect(detectDateFormat('en', ['en-US'], 'America/New_York')).toBe('US')
    expect(detectDateFormat('en', ['en-GB'], 'Europe/London')).toBe('GB')
    expect(detectDateFormat('el', ['en-US'], 'America/New_York')).toBe('GR')
  })

  it('a chosen format wins over detection', () => {
    expect(fmt(formatLocaleFor('en', 'US', ['en-GB'], 'Europe/Athens'))).toBe(
      '11/15/2026 1,234.5',
    )

    expect(fmt(formatLocaleFor('en', 'GB', [], 'Europe/Athens'))).toBe('15/11/2026 1,234.5')
    expect(fmt(formatLocaleFor('el', 'auto', [], undefined))).toBe('15/11/2026 1.234,5')
  })
})

describe('pickLanguage', () => {
  it("prefers this phone's choice over the grove's", () => {
    expect(pickLanguage('en', 'el', 'el')).toBe('en')
  })

  it("starts from the grove's language, then the browser's", () => {
    expect(pickLanguage(null, 'el', 'en')).toBe('el')
    expect(pickLanguage(undefined, undefined, 'en')).toBe('en')
  })

  it('ignores anything that is not a language', () => {
    expect(pickLanguage('de', undefined, 'el')).toBe('el')
  })
})

describe('other languages', () => {
  it("use their own style, or the browser's country", () => {
    expect(fmt(formatLocaleFor('es', 'auto', ['es-ES'], 'Europe/Madrid'))).toBe(
      '15/11/2026 1234,5',
    )

    expect(formatLocaleFor('fr', 'auto', ['fr-TN'], 'Africa/Tunis')).toBe('fr-TN')
    expect(formatLocaleFor('pt', 'auto', ['en-US'], undefined)).toBe('pt-PT')
    expect(fmt(formatLocaleFor('tr', 'auto', [], undefined))).toBe('15.11.2026 1.234,5')
  })

  it('a point for decimals where the language has one', () => {
    expect(fmt(formatLocaleFor('es', 'GB', ['es-ES'], undefined))).toBe('15/11/2026 1,234.5')
  })

  it('pick the first browser language the app has', () => {
    expect(browserLanguage(['de-DE', 'it-IT', 'en'])).toBe('it')
    expect(browserLanguage(['pt-BR'])).toBe('pt')
    expect(browserLanguage(['ja'])).toBe('en')
  })
})

describe('number style and date order, chosen apart', () => {
  it('reads what an old combined choice meant', () => {
    expect(formatChoices({ dateFormat: 'US' })).toEqual({
      numberStyle: 'point',
      dateOrder: 'mdy',
    })

    expect(formatChoices({ dateFormat: 'GR' })).toEqual({
      numberStyle: 'comma',
      dateOrder: 'dmy',
    })

    expect(formatChoices(undefined)).toEqual({ numberStyle: 'auto', dateOrder: 'auto' })
    expect(formatChoices({ dateFormat: 'US', numberStyle: 'comma' }).numberStyle).toBe('comma')
  })

  it('writes numbers any way in any language', () => {
    function number(lang: 'el' | 'ar' | 'fr', style: 'comma' | 'point' | 'space') {
      return new Intl.NumberFormat(numberLocaleFor(lang, style, [], undefined)).format(1234.5)
    }

    expect(number('el', 'comma')).toBe('1.234,5')
    expect(number('el', 'point')).toBe('1,234.5')
    expect(number('ar', 'point')).toBe('1,234.5')
    expect(number('el', 'space').replaceAll(/\s/gu, ' ')).toBe('1 234,5')
    // The language's own locale is kept when it already writes numbers that way.
    expect(numberLocaleFor('el', 'comma', [], undefined)).toBe('el-GR')
  })

  it('writes numeric dates in any order in any language', () => {
    const day = new Date(2026, 10, 15)

    expect(numericDate(day, 'mdy', 'el-GR')).toBe('11/15/2026')
    expect(numericDate(day, 'ymd', 'el-GR')).toBe('2026-11-15')
    expect(numericDate(day, 'dmy', 'tr-TR')).toBe('15.11.2026')
    expect(numericDate(day, 'mdy', 'tr-TR')).toBe('11/15/2026')
    expect(dateLocaleFor('en', 'mdy', [], undefined)).toBe('en-US')
    expect(resolvedDateOrder('auto', 'en-US')).toBe('mdy')
  })

  it('reads typed dates in the chosen order', () => {
    expect(parseTypedDate('11/15/2026', 'mdy', '2026-12-09')).toBe('2026-11-15')
    expect(parseTypedDate('15/11/2026', 'dmy', '2026-12-09')).toBe('2026-11-15')
    expect(isCompleteTypedDate('2026-11-15', 'mdy')).toBe(true)
  })
})
