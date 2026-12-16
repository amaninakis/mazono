import { describe, expect, it } from 'vitest'
import { readDisplayChoices, shownDisplay } from './displayChoices'

describe('readDisplayChoices', () => {
  it('reads what was saved', () => {
    expect(
      readDisplayChoices('{"numberStyle":"point","dateOrder":"mdy","yieldFormat":"percent"}'),
    ).toEqual({ numberStyle: 'point', dateOrder: 'mdy', yieldFormat: 'percent' })
  })

  it('leaves out what is missing or not understood', () => {
    expect(readDisplayChoices('{"numberStyle":"roman","yieldFormat":"percent"}')).toEqual({
      yieldFormat: 'percent',
    })

    expect(readDisplayChoices(null)).toEqual({})
    expect(readDisplayChoices('not json')).toEqual({})
    expect(readDisplayChoices('42')).toEqual({})
  })
})

describe('shownDisplay', () => {
  const grove = {
    yieldFormat: 'ratio' as const,
    numberStyle: 'comma' as const,
    dateOrder: 'dmy' as const,
  }

  it('follows the grove until the phone chooses', () => {
    expect(shownDisplay({}, grove)).toEqual({
      numberStyle: 'comma',
      dateOrder: 'dmy',
      yieldFormat: 'ratio',
    })
  })

  it("keeps the phone's own choices, each on its own", () => {
    expect(shownDisplay({ dateOrder: 'mdy', yieldFormat: 'percent' }, grove)).toEqual({
      numberStyle: 'comma',
      dateOrder: 'mdy',
      yieldFormat: 'percent',
    })
  })

  it("reads a grove's old combined format", () => {
    expect(shownDisplay({}, { yieldFormat: 'percent', dateFormat: 'US' })).toEqual({
      numberStyle: 'point',
      dateOrder: 'mdy',
      yieldFormat: 'percent',
    })
  })

  it('has sensible defaults before the grove has loaded', () => {
    expect(shownDisplay({}, undefined)).toEqual({
      numberStyle: 'auto',
      dateOrder: 'auto',
      yieldFormat: 'ratio',
    })
  })
})
