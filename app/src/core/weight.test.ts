import { describe, expect, it } from 'vitest'
import {
  guessWeightUnit,
  inPounds,
  roundKg,
  savedPrice,
  savedWeight,
  shownPrice,
  shownWeight,
} from './weight'

describe('kilos and pounds', () => {
  it('converts weights and prices both ways', () => {
    expect(shownWeight(45.359237, 'lb')).toBeCloseTo(100, 9)
    expect(roundKg(savedWeight(100, 'lb'))).toBe(45.359237)
    expect(shownWeight(12, 'kg')).toBe(12)
    expect(shownWeight(12, undefined)).toBe(12)
    // A price per pound is less than per kilo; the money for the same oil is the same.
    expect(shownPrice(10, 'lb')).toBeCloseTo(4.5359237, 9)
    expect(shownWeight(100, 'lb') * shownPrice(10, 'lb')).toBeCloseTo(1000, 9)
    expect(savedPrice(shownPrice(8.5, 'lb'), 'lb')).toBeCloseTo(8.5, 9)
  })

  it('guesses pounds only in the United States', () => {
    expect(guessWeightUnit(['en-US'], 'America/Los_Angeles')).toBe('lb')
    expect(guessWeightUnit(['en-US'], 'Europe/Athens')).toBe('kg')
    expect(guessWeightUnit(['en-GB'], 'Europe/London')).toBe('kg')
    expect(guessWeightUnit(['es-US'], undefined)).toBe('lb')
    expect(guessWeightUnit(['es-AR'], 'America/Argentina/Buenos_Aires')).toBe('kg')
  })

  it('says pounds in each language', () => {
    expect(inPounds('Olives (kg)', 'en')).toBe('Olives (lb)')
    expect(inPounds('Each kilo you sold left you', 'en')).toBe('Each pound you sold left you')
    expect(inPounds('Ελαιόλαδο ανά κιλό · 12 κιλά', 'el')).toBe(
      'Ελαιόλαδο ανά λίβρα · 12 λίβρες',
    )

    expect(inPounds('Precio ({{currency}} por kg)', 'es')).toBe('Precio ({{currency}} por lb)')
    expect(inPounds('zeytin ve zeytinyağı kilosunu yazın', 'tr')).toBe(
      'zeytin ve zeytinyağı libresini yazın',
    )

    expect(inPounds('{{kg}} كغ زيت', 'ar')).toBe('{{kg}} رطل زيت')
  })

  it('keeps kilos where the thing itself is weighed in kilos', () => {
    expect(inPounds('a 17-kilo olive oil tin', 'en', 'compare.ref.oilTin.one')).toBe(
      'a 17-kilo olive oil tin',
    )

    expect(inPounds('Kilos (kg)', 'en', 'settings.weightKg')).toBe('Kilos (kg)')
  })
})
