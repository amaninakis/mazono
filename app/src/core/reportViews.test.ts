import type { FieldSeasonCell, FieldSeasonReport } from './reports'
import type { Field, ISODate } from './types'
import { describe, expect, it } from 'vitest'
import {
  allFieldsValue,
  closeToRecords,
  fieldMetricValue,
  fieldRanking,
  harvestGoing,
  percentChange,
  priceLine,
  recordsOfSeason,
  seasonStats,
  seasonWrapUp,
  unitsBySeason,
} from './reportViews'

function cell(values: Partial<FieldSeasonCell>): FieldSeasonCell {
  return { oilKg: 0, netKg: 0, oliveKg: 0, trees: 0, units: {}, perTreeOf: 0, ...values }
}

function field(id: string): Field {
  const made: Field = {
    id,
    farmId: 'farm',
    updatedAt: 0,
    name: id,
    trees: 0,
    archived: false,
    order: 0,
  }

  return made
}

const report: FieldSeasonReport = {
  seasons: [2024, 2025, 2026],
  rows: [
    {
      field: field('north'),
      cells: {
        2024: cell({ oilKg: 300, oliveKg: 1500, units: { sack: 70 }, perTreeOf: 100 }),
        2025: cell({ oilKg: 340, oliveKg: 1700, units: { sack: 80 }, perTreeOf: 100 }),
        2026: cell({ oilKg: 400, oliveKg: 2000, units: { sack: 95 }, perTreeOf: 100 }),
      },
    },
    {
      field: field('south'),
      cells: {
        2026: cell({ oilKg: 150, oliveKg: 900, units: { sack: 42 }, perTreeOf: 30 }),
      },
    },
  ],
}

describe('percentChange', () => {
  it('rounds to whole percent and needs something to compare with', () => {
    expect(percentChange(112, 100)).toBe(12)
    expect(percentChange(90, 100)).toBe(-10)
    expect(percentChange(5, 0)).toBeNull()
  })
})

describe('fieldMetricValue', () => {
  const north = report.rows[0].cells[2026]

  it('works out every measure', () => {
    expect(fieldMetricValue(north, 'oil')).toBe(400)
    expect(fieldMetricValue(north, 'oilPerTree')).toBe(4)
    expect(fieldMetricValue(north, 'olives')).toBe(95)
    expect(fieldMetricValue(north, 'olives', 'kg')).toBe(2000)
    expect(fieldMetricValue(north, 'olivesPerTree', 'kg')).toBe(20)
    expect(fieldMetricValue(north, 'yield')).toBe(0.2)
  })

  it('has no value without the numbers it needs', () => {
    expect(fieldMetricValue(undefined, 'oil')).toBeNull()
    expect(fieldMetricValue(cell({ oilKg: 10 }), 'oilPerTree')).toBeNull()
  })
})

describe('fieldRanking', () => {
  it('ranks best first and compares each field with its own earlier average', () => {
    const ranks = fieldRanking(report, 2026, 'oilPerTree')

    expect(ranks.map((rank) => rank.fieldId)).toEqual(['south', 'north'])
    // north: 4 kg now against (3 + 3.4) / 2 = 3.2 before.
    expect(ranks[1].change).toBe(25)
    expect(ranks[0].change).toBeNull()
  })
})

describe('allFieldsValue', () => {
  it('works per tree out of the totals', () => {
    expect(allFieldsValue(report, 2026, 'oilPerTree')).toBeCloseTo(550 / 130)
    expect(allFieldsValue(report, 2026, 'olives', 'kg')).toBe(2900)
    expect(allFieldsValue(report, 2023, 'oil')).toBeNull()
  })
})

describe('seasonStats', () => {
  it('finds the best season and averages the earlier ones', () => {
    const stats = seasonStats(
      [
        { season: 2024, value: 2400 },
        { season: 2025, value: 1600 },
        { season: 2026, value: 1900 },
      ],
      2026,
    )

    expect(stats.best).toEqual({ season: 2024, value: 2400 })
    expect(stats.average).toBe(2000)
  })
})

describe('closeToRecords', () => {
  function row(season: number, netKg: number, oliveKg: number) {
    return { season, extractions: 1, oilKg: netKg, chargesKg: 0, netKg, oliveKg }
  }

  it('lists records within reach (olive oil produced), not those passed or far away', () => {
    const history = [row(2024, 2400, 12_000), row(2025, 1000, 9000), row(2026, 2000, 13_000)]

    expect(closeToRecords(history, 2026)).toEqual([
      { kind: 'oil', now: 2000, record: 2400, recordSeason: 2024, share: 2000 / 2400 },
    ])

    expect(closeToRecords([row(2024, 2400, 12_000), row(2026, 500, 1000)], 2026)).toEqual([])
  })
})

describe('recordsOfSeason', () => {
  it('names the records set in a season', () => {
    expect(
      recordsOfSeason(
        {
          bestYear: { year: 2024, oilKg: 2600, netKg: 2400 },
          bestFieldYear: { fieldId: 'north', year: 2026, kgPerTree: 4 },
          bestProduction: { date: '2026-11-13', oliveKg: 480, oilKg: 100 },
          lowestAcidity: { date: '2024-11-20', acidity: 0.2 },
        },
        2026,
        10,
      ),
    ).toEqual(['bestFieldYear', 'bestProduction'])
  })
})

describe('priceLine', () => {
  it('places break-even and the average price on one line and works out what each kg left', () => {
    const line = priceLine({ breakEvenPrice: 2.1, averagePrice: 7 })

    expect(line.price).toBeCloseTo(1 / 1.2)
    expect(line.breakEven).toBeCloseTo(0.3 / 1.2)
    expect(line.marginPerKg).toBeCloseTo(4.9)
    expect(line.from).toBe(0)
    expect(priceLine({}).breakEven).toBeUndefined()
  })

  it('zooms in when the prices are close together', () => {
    const line = priceLine({ breakEvenPrice: 6.2, averagePrice: 7 })

    expect(line.from).toBe(5.5)
    expect(line.to).toBe(7.5)
    expect(line.breakEven).toBeCloseTo(0.35)
    expect(line.price).toBeCloseTo(0.75)

    // The case from the phone: no price sits at either end.
    const bunched = priceLine({ breakEvenPrice: 4.61, averagePrice: 4 })

    expect(bunched.from).toBe(3.5)
    expect(bunched.to).toBe(5)
    expect(bunched.breakEven).toBeLessThan(0.8)
    expect(bunched.marginPerKg).toBeCloseTo(-0.61)
  })
})

describe('harvestGoing', () => {
  function entry(date: ISODate, taskTypeId = 'harvest') {
    return { date, taskTypeId }
  }
  const harvestTypeIds = new Set(['harvest'])

  it('goes on while olives wait for the mill or harvest work was recent', () => {
    const base = { harvestTypeIds, today: '2026-12-20' }

    expect(harvestGoing({ ...base, entries: [entry('2026-12-01')], waitingKg: 0 })).toBe(true)
    expect(harvestGoing({ ...base, entries: [entry('2026-11-10')], waitingKg: 0 })).toBe(false)
    expect(harvestGoing({ ...base, entries: [entry('2026-11-10')], waitingKg: 300 })).toBe(
      true,
    )

    expect(
      harvestGoing({ ...base, entries: [entry('2026-12-10', 'pruning')], waitingKg: 0 }),
    ).toBe(false)
  })
})

describe('seasonWrapUp', () => {
  function row(season: number, oilKg: number) {
    return { season, extractions: 1, oilKg, chargesKg: 0, netKg: oilKg, oliveKg: oilKg * 5 }
  }

  it('compares the season with the best earlier one', () => {
    expect(seasonWrapUp([row(2024, 1400), row(2026, 1200)], 2026)).toEqual({
      oilKg: 1200,
      best: { season: 2024, oilKg: 1400 },
      share: 1200 / 1400,
    })

    expect(seasonWrapUp([row(2026, 1200)], 2026)).toEqual({ oilKg: 1200 })
    expect(seasonWrapUp([row(2024, 1400)], 2026)).toBeUndefined()
  })
})

describe('unitsBySeason', () => {
  it('adds up one unit per year from harvest work only', () => {
    function work(date: ISODate, taskTypeId: string, sacks: number, bins = 0) {
      return {
        date,
        taskTypeId,
        quantities: [
          { unitId: 'sack', amount: sacks },
          { unitId: 'bin', amount: bins },
        ],
      }
    }
    const bySeason = unitsBySeason({
      entries: [
        work('2025-11-03', 'harvest', 20, 2),
        work('2025-11-04', 'harvest', 15),
        work('2026-11-02', 'harvest', 30),
        work('2026-11-05', 'pruning', 99),
        { ...work('2026-11-06', 'harvest', 50), deletedAt: 1 },
      ],
      harvestTypeIds: new Set(['harvest']),
      unitId: 'sack',
    })

    expect([...bySeason.entries()]).toEqual([
      [2025, 35],
      [2026, 30],
    ])
  })
})
