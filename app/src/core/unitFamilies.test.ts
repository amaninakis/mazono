import { describe, expect, it } from 'vitest'
import { halfPairs, inShownUnits, shownUnitOf } from './unitFamilies'

const sack = { id: 'sack', isDefault: true }
const half = { id: 'half', isDefault: false, halfOf: 'sack' }
const crate = { id: 'crate', isDefault: false }

describe('half units', () => {
  it('count as half of their full unit', () => {
    expect(
      inShownUnits(
        [
          { unitId: 'sack', amount: 1 },
          { unitId: 'half', amount: 1 },
          { unitId: 'crate', amount: 2 },
        ],
        [sack, half, crate],
      ),
    ).toEqual([
      { unitId: 'sack', amount: 1.5 },
      { unitId: 'crate', amount: 2 },
    ])
  })

  it('are counted in half units when the half is the default', () => {
    const units = [
      { ...sack, isDefault: false },
      { ...half, isDefault: true },
    ]

    expect(
      inShownUnits(
        [
          { unitId: 'sack', amount: 3 },
          { unitId: 'half', amount: 1 },
        ],
        units,
      ),
    ).toEqual([{ unitId: 'half', amount: 7 }])

    expect(shownUnitOf('sack', units)).toBe('half')
  })

  it('are on their own when not linked, or linked to something that cannot take them', () => {
    const units = [
      sack,
      { id: 'half', isDefault: false },
      { id: 'quarter', isDefault: false, halfOf: 'half2' },
      { id: 'half2', isDefault: false, halfOf: 'sack' },
      { id: 'other', isDefault: false, halfOf: 'sack' },
      { id: 'self', isDefault: false, halfOf: 'self' },
    ]

    expect([...halfPairs(units)]).toEqual([['half2', 'sack']])
    expect(inShownUnits([{ unitId: 'half', amount: 2 }], units)).toEqual([
      { unitId: 'half', amount: 2 },
    ])

    expect(inShownUnits([{ unitId: 'half', amount: 2 }], undefined)).toEqual([
      { unitId: 'half', amount: 2 },
    ])
  })
})
