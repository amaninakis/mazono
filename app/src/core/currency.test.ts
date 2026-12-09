import { describe, expect, it } from 'vitest'
import { currencyOptions } from './currency'
import { formatMoney } from './format'
import { guessCurrency } from './locale'

describe('currency', () => {
  it('names the currencies in the app language', () => {
    const options = currencyOptions('es')

    expect(options[0]).toEqual({ code: 'EUR', label: 'Euro (EUR)' })
    expect(options.find((option) => option.code === 'TRY')?.label).toBe('Lira turca (TRY)')
  })

  it('keeps a currency that is not in the list', () => {
    expect(currencyOptions('en', 'JPY').at(-1)?.code).toBe('JPY')
  })

  it('formats money where each language puts the symbol', () => {
    expect(formatMoney(1234.5, 'el-GR', 'EUR')).toBe('1.234,50 €')
    expect(formatMoney(1234.5, 'en-GB', 'EUR')).toBe('€1,234.50')
    expect(formatMoney(1234.5, 'en-DE', 'EUR')).toBe('1.234,50 €')
    expect(formatMoney(1234.5, 'tr-TR', 'TRY')).toBe('₺1.234,50')
    expect(formatMoney(-12.5, 'fr-TN', 'TND')).toBe('−12,50 DT')
    expect(formatMoney(1234.5, 'es-CL', 'CLP')).toBe('$1.235')
  })

  it('guesses the currency from the time zone or the country', () => {
    expect(guessCurrency('fr', ['fr-FR'], 'Africa/Tunis')).toBe('TND')
    expect(guessCurrency('tr', ['tr'], undefined)).toBe('TRY')
    expect(guessCurrency('en', ['en-US'], 'America/Los_Angeles')).toBe('USD')
    expect(guessCurrency('es', ['es-ES'], 'Europe/Madrid')).toBe('EUR')
    expect(guessCurrency('el', ['el-GR'], 'Europe/Athens')).toBe('EUR')
  })
})
