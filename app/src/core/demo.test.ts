import { describe, expect, it } from 'vitest'
import { demoGrove, type DemoNames } from './demo'
import { unitWeights } from './oil'
import { yearSummary } from './yearReport'

const names: DemoNames = {
  grove: 'Example grove',
  fields: ['Plain', 'Olive patch', 'Stream', 'Upper vineyard'],
  mills: ['Valley mill', 'Village co-op'],
  buyers: ['Co-op', 'Olive oil trader'],
  sack: 'Sack',
  sacks: 'Sacks',
  halfSack: 'Half sack',
  halfSacks: 'Half sacks',
  sprayingTask: 'Olive fly spraying',
  fertilizer: 'Ammonium nitrate',
  fuelParty: 'Petrol station',
  suppliesParty: 'Farm supplies',
  labourParty: 'Day wages',
  subsidyParty: 'Single payment',
}

describe('demo grove', () => {
  it('is the same every time for the same day', () => {
    const one = demoGrove({ language: 'en', today: '2026-11-12', names })
    const two = demoGrove({ language: 'en', today: '2026-11-12', names })

    expect(two).toEqual(one)
  })

  it('has nothing after today, and the harvest under way in November', () => {
    const grove = demoGrove({ language: 'en', today: '2026-11-12', names })

    expect(grove.entries.every((entry) => entry.date <= '2026-11-12')).toBe(true)
    expect(grove.transactions.every((item) => item.date <= '2026-11-12')).toBe(true)
    const harvest = grove.taskTypes.find((type) => type.builtin === 'harvest')!.id
    const thisYear = grove.entries.filter(
      (entry) => entry.taskTypeId === harvest && entry.date >= '2026-10-01',
    )
    const trees = thisYear.reduce((sum, entry) => sum + (entry.trees ?? 0), 0)

    expect(trees).toBeGreaterThan(50)
    expect(trees).toBeLessThan(395)
  })

  it('has three years whose pressings teach the sack’s weight', () => {
    const grove = demoGrove({ language: 'en', today: '2026-12-13', names })
    const weights = unitWeights(grove.units, grove.extractions)

    expect(weights[grove.units[0].id].kg).toBeGreaterThan(44)
    expect(weights[grove.units[0].id].kg).toBeLessThan(52)
    expect(weights[grove.units[1].id].kg).toBeCloseTo(weights[grove.units[0].id].kg / 2)

    for (const season of [2024, 2025, 2026]) {
      const summary = yearSummary({
        season,
        entries: grove.entries,
        extractions: grove.extractions,
        fields: grove.fields,
        taskTypes: grove.taskTypes,
        units: grove.units,
      })

      expect(summary.productions).toBeGreaterThan(2)
      expect(summary.oilKg).toBeGreaterThan(500)
    }
    const allocated = new Set(
      grove.extractions.flatMap((pressing) =>
        pressing.allocations.map((part) => part.entryId),
      ),
    )

    expect(grove.entries.filter((entry) => allocated.has(entry.id)).length).toBe(
      allocated.size,
    )
  })

  it('prices the olive oil in the grove’s money', () => {
    const euros = demoGrove({ language: 'el', today: '2026-12-13', names })
    const lira = demoGrove({ language: 'tr', today: '2026-12-13', names })

    expect(euros.settings.currency).toBe('EUR')
    expect(lira.settings.currency).toBe('TRY')

    function price(grove: typeof euros) {
      return grove.transactions.find((item) => item.kind === 'sale')!.pricePerKg!
    }

    expect(price(lira) / price(euros)).toBeGreaterThan(30)
  })
})
