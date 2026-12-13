import type { Unit, UnitAmount } from './types'

/*
 * A half unit linked to its full unit (a half sack to a sack) counts as part of it: 1 sack and
 * 1 half sack make 1½ sacks. Totals, yields and weights are worked out in one of the two, the
 * "shown" unit: the half when it is the grove's default unit (someone who fills half sacks
 * counts in half sacks), otherwise the full one. What was entered is kept as it was typed.
 */

export type LinkedUnit = Pick<Unit, 'id' | 'isDefault'> & { halfOf?: string }

/** For a unit: the unit its amounts are counted in, and how many of that one it is. */
export interface ShownUnit {
  id: string
  per: number
}

/**
 * The full unit each half belongs to. A half links only to a unit that is not itself a half,
 * and a full unit takes only one half (the first); anything else counts on its own.
 */
export function halfPairs(units: readonly LinkedUnit[]): Map<string, string> {
  const byId = new Map(units.map((unit) => [unit.id, unit]))
  const pairs = new Map<string, string>()
  const taken = new Set<string>()
  for (const unit of units) {
    const full = unit.halfOf ? byId.get(unit.halfOf) : undefined
    if (!full || full.id === unit.id || full.halfOf || taken.has(full.id)) {
      continue
    }
    pairs.set(unit.id, full.id)
    taken.add(full.id)
  }

  return pairs
}

/** Every linked unit with the unit it is counted in; units on their own are left out. */
export function shownUnits(units: readonly LinkedUnit[]): Map<string, ShownUnit> {
  const byId = new Map(units.map((unit) => [unit.id, unit]))
  const shown = new Map<string, ShownUnit>()
  for (const [halfId, fullId] of halfPairs(units)) {
    if (byId.get(halfId)?.isDefault) {
      shown.set(halfId, { id: halfId, per: 1 })
      shown.set(fullId, { id: halfId, per: 2 })
    } else {
      shown.set(halfId, { id: fullId, per: 0.5 })
      shown.set(fullId, { id: fullId, per: 1 })
    }
  }

  return shown
}

/** The unit an amount in this unit is counted in (itself when it is not linked). */
export function shownUnitOf(unitId: string, units: readonly LinkedUnit[]): string {
  return shownUnits(units).get(unitId)?.id ?? unitId
}

/**
 * Amounts in the units they are counted in, added up: 1 sack + 1 half sack → 1½ sacks
 * (or 3 half sacks when the half sack is the default unit). Without units, unchanged.
 */
export function inShownUnits(
  quantities: readonly UnitAmount[],
  units: readonly LinkedUnit[] | undefined,
): UnitAmount[] {
  const shown = units ? shownUnits(units) : undefined
  if (!shown?.size) {
    return [...quantities]
  }
  const out = new Map<string, number>()
  for (const quantity of quantities) {
    const target = shown.get(quantity.unitId)
    const id = target?.id ?? quantity.unitId
    out.set(id, (out.get(id) ?? 0) + quantity.amount * (target?.per ?? 1))
  }

  return [...out].map(([unitId, amount]) => ({ unitId, amount }))
}
