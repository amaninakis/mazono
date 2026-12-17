import { describe, expect, it } from 'vitest'
import { guessYieldFormat } from './yieldGuess'

describe('guessYieldFormat', () => {
  it('goes by the country of the time zone first', () => {
    expect(guessYieldFormat('en', ['en-US'], 'Europe/Athens')).toBe('ratio')
    expect(guessYieldFormat('fr', ['fr-FR'], 'Africa/Tunis')).toBe('ratio')
    expect(guessYieldFormat('el', ['el-GR'], 'Europe/Madrid')).toBe('percent')
    expect(guessYieldFormat('it', ['it-IT'], 'Europe/Rome')).toBe('percent')
  })

  it("then by the browser's region", () => {
    expect(guessYieldFormat('en', ['en-CY'], 'Europe/Berlin')).toBe('ratio')
    expect(guessYieldFormat('ar', ['ar-TN'], undefined)).toBe('ratio')
    expect(guessYieldFormat('el', ['el-DE'], undefined)).toBe('percent')
    expect(guessYieldFormat('es', ['es-419', 'es-AR'], undefined)).toBe('percent')
  })

  it('then by the language', () => {
    expect(guessYieldFormat('el', ['el'], undefined)).toBe('ratio')
    expect(guessYieldFormat('tr', [], 'Asia/Jerusalem')).toBe('ratio')
    expect(guessYieldFormat('pt', ['pt'], undefined)).toBe('percent')
    expect(guessYieldFormat('en', [], undefined)).toBe('percent')
  })
})
