import type { FarmRecords } from './records'
import type { FieldSeasonCell, FieldSeasonReport, SeasonHistoryRow } from './reports'
import type { ISODate, TaskEntry, Unit } from './types'
import { addDays, seasonOf } from './dates'
import { inShownUnits } from './unitFamilies'

/* What the reports show at the top: the answers, how they changed, and the bests. */

/** Change from `then` to `now` in whole percent; null when there is nothing to compare. */
export function percentChange(now: number, then: number): number | null {
  if (!(then > 0) || !Number.isFinite(now)) {
    return null
  }

  return Math.round(((now - then) / then) * 100)
}

/** What the Fields report ranks the fields by. */
export type FieldMetric = 'oilPerTree' | 'oil' | 'olivesPerTree' | 'olives' | 'yield'
/** Olives counted in the units they were collected in (sacks…) or in kilos. */
export type OliveMeasure = 'units' | 'kg'

function unitsOf(cell: FieldSeasonCell) {
  return Object.values(cell.units).reduce((sum, amount) => sum + amount, 0)
}

/** A field's number for one season; null when it cannot be worked out. */
export function fieldMetricValue(
  cell: FieldSeasonCell | undefined,
  metric: FieldMetric,
  measure: OliveMeasure = 'units',
): number | null {
  if (!cell) {
    return null
  }
  const olives = measure === 'units' ? unitsOf(cell) : cell.oliveKg

  const perTree = cell.perTreeOf || 0
  const values: Record<FieldMetric, number | null> = {
    oil: cell.oilKg || null,
    olives: olives || null,
    yield: cell.oliveKg && cell.oilKg ? cell.oilKg / cell.oliveKg : null,
    oilPerTree: perTree && cell.oilKg ? cell.oilKg / perTree : null,
    olivesPerTree: perTree && olives ? olives / perTree : null,
  }

  return values[metric]
}

export interface FieldRank {
  fieldId: string
  value: number
  /** Against the field's own average of the earlier seasons, in percent. */
  change: number | null
  cell: FieldSeasonCell
}

/**
 * The fields with a number for the season, best first (highest; for yield too, oil ÷ olives).
 */
export function fieldRanking(
  report: FieldSeasonReport,
  season: number,
  metric: FieldMetric,
  measure: OliveMeasure = 'units',
): FieldRank[] {
  const ranks: FieldRank[] = []
  for (const row of report.rows) {
    const cell = row.cells[season]
    const value = fieldMetricValue(cell, metric, measure)
    if (value == null || !cell) {
      continue
    }
    const earlier = report.seasons
      .filter((year) => year < season)
      .map((year) => fieldMetricValue(row.cells[year], metric, measure))
      .filter((each): each is number => each != null)
    const average = earlier.length
      ? earlier.reduce((sum, each) => sum + each, 0) / earlier.length
      : 0
    ranks.push({ fieldId: row.field.id, value, change: percentChange(value, average), cell })
  }

  return ranks.sort((left, right) => right.value - left.value)
}

/**
 * All the fields together in one season: totals are added up, and "per tree" and yield are
 * worked out from the totals, so a small field does not weigh as much as a big one.
 */
export function allFieldsValue(
  report: FieldSeasonReport,
  season: number,
  metric: FieldMetric,
  measure: OliveMeasure = 'units',
): number | null {
  const total: FieldSeasonCell = {
    oilKg: 0,
    netKg: 0,
    oliveKg: 0,
    trees: 0,
    units: {},
    perTreeOf: 0,
  }
  let any = false
  for (const row of report.rows) {
    const cell = row.cells[season]
    if (!cell) {
      continue
    }
    any = true
    total.oilKg += cell.oilKg
    total.oliveKg += cell.oliveKg
    total.perTreeOf += cell.perTreeOf

    for (const [unitId, amount] of Object.entries(cell.units)) {
      total.units[unitId] = (total.units[unitId] ?? 0) + amount
    }
  }

  return any ? fieldMetricValue(total, metric, measure) : null
}

/** The best season and the average of the seasons before `current`. */
export function seasonStats(
  rows: { season: number; value: number }[],
  current: number,
): { best?: { season: number; value: number }; average?: number } {
  const withValue = rows.filter((row) => row.value > 0)
  const best = withValue.reduce<(typeof withValue)[number] | undefined>(
    (top, row) => (!top || row.value > top.value ? row : top),
    undefined,
  )
  const earlier = withValue.filter((row) => row.season < current)
  const average = earlier.length
    ? earlier.reduce((sum, row) => sum + row.value, 0) / earlier.length
    : undefined

  return { best, average }
}

export interface CloseRecord {
  kind: 'oil' | 'olives'
  now: number
  record: number
  recordSeason: number
  /** How far this season has come towards the record, 0–1. */
  share: number
}

/**
 * Season records this season could still break: most olive oil produced and most olives in a
 * year, when this season has reached at least half of the record but not passed it.
 */
export function closeToRecords(history: SeasonHistoryRow[], current: number): CloseRecord[] {
  const now = history.find((row) => row.season === current)
  if (!now) {
    return []
  }
  const earlier = history.filter((row) => row.season < current)
  const list: CloseRecord[] = []
  for (const kind of ['oil', 'olives'] as const) {
    function pick(row: SeasonHistoryRow) {
      return kind === 'oil' ? row.oilKg : row.oliveKg
    }
    const top = earlier.reduce<SeasonHistoryRow | undefined>(
      (best, row) => (!best || pick(row) > pick(best) ? row : best),
      undefined,
    )
    if (!top || pick(top) <= 0) {
      continue
    }
    const share = pick(now) / pick(top)
    if (share >= 0.5 && share < 1) {
      list.push({ kind, now: pick(now), record: pick(top), recordSeason: top.season, share })
    }
  }

  return list
}

/** The records set in this season: their keys, in the order of the record cards. */
export function recordsOfSeason(
  records: FarmRecords,
  season: number,
  seasonStartMonth = 3,
): (keyof FarmRecords)[] {
  function inSeason(date: string) {
    return seasonOf(date, seasonStartMonth) === season
  }
  const checks: [keyof FarmRecords, boolean | undefined][] = [
    ['bestYear', records.bestYear && records.bestYear.year === season],
    ['bestYieldYear', records.bestYieldYear && records.bestYieldYear.year === season],
    ['bestFieldYear', records.bestFieldYear && records.bestFieldYear.year === season],
    ['bestProduction', records.bestProduction && inSeason(records.bestProduction.date)],
    [
      'biggestProduction',
      records.biggestProduction && inSeason(records.biggestProduction.date),
    ],
    ['biggestDay', records.biggestDay && inSeason(records.biggestDay.date)],
    ['mostTreesDay', records.mostTreesDay && inSeason(records.mostTreesDay.date)],
    ['lowestAcidity', records.lowestAcidity && inSeason(records.lowestAcidity.date)],
    ['bestPrice', records.bestPrice && inSeason(records.bestPrice.date)],
  ]

  return checks.filter(([, set]) => set).map(([key]) => key)
}

/**
 * Where the cost per kg, the break-even price and the average sale price sit on one line
 * (0–1 each), and what each sold kg left after its cost. The line starts at 0 unless the
 * prices are close together; then it starts a little below the lowest (in steps of 0,50 €)
 * so they spread out instead of bunching at the right end. `from` and `to` are its ends.
 */
export function priceLine(input: { breakEvenPrice?: number; averagePrice?: number }): {
  breakEven?: number
  price?: number
  marginPerKg?: number
  from: number
  to: number
} {
  const prices = [input.breakEvenPrice, input.averagePrice]
    .filter((price): price is number => price != null)
    .map((price) => Math.max(price, 0))
  const highest = Math.max(0, ...prices)
  const lowest = prices.length ? Math.min(...prices) : 0
  /** Below this share of the highest price the prices are spread enough from 0. */
  const ZOOM_FROM = 0.4
  const STEP = 0.5
  /** Room left after the highest price, so its label never sits on the card's edge. */
  const ROOM_AFTER = 1.2
  let from = 0
  let to = highest * ROOM_AFTER
  if (prices.length > 1 && highest > 0 && lowest / highest > ZOOM_FROM) {
    // Zoomed in: leave half the spread (rounded out to 0,50 €) free on both sides.
    const spread = Math.max(highest - lowest, STEP / 2)
    from = Math.max(0, Math.floor((lowest - spread / 2) / STEP) * STEP)
    to = Math.ceil((highest + spread / 2) / STEP) * STEP
  }
  function at(value?: number) {
    return value == null || to <= from ? undefined : (Math.max(value, 0) - from) / (to - from)
  }

  return {
    breakEven: at(input.breakEvenPrice),
    price: at(input.averagePrice),
    marginPerKg:
      input.averagePrice != null && input.breakEvenPrice != null
        ? input.averagePrice - input.breakEvenPrice
        : undefined,
    from,
    to,
  }
}

/** Days after the last harvest work that the harvest still counts as going on. */
export const HARVEST_QUIET_DAYS = 30

/**
 * Whether this year's harvest is still going on: olives are waiting for the mill, or there
 * was harvest work in the last 30 days. Records "within reach" make sense only then.
 */
export function harvestGoing(input: {
  entries: Pick<TaskEntry, 'date' | 'deletedAt' | 'taskTypeId'>[]
  harvestTypeIds: Set<string>
  waitingKg: number
  today: ISODate
}): boolean {
  if (input.waitingKg > 0) {
    return true
  }
  const since = addDays(input.today, -HARVEST_QUIET_DAYS)

  return input.entries.some(
    (entry) =>
      !entry.deletedAt &&
      input.harvestTypeIds.has(entry.taskTypeId) &&
      entry.date >= since &&
      entry.date <= input.today,
  )
}

/** How the season ended against the best earlier one, in olive oil produced. */
export function seasonWrapUp(
  history: SeasonHistoryRow[],
  current: number,
): { oilKg: number; best?: { season: number; oilKg: number }; share?: number } | undefined {
  const now = history.find((row) => row.season === current)
  if (!now || now.oilKg <= 0) {
    return undefined
  }
  const top = history
    .filter((row) => row.season < current && row.oilKg > 0)
    .reduce<SeasonHistoryRow | undefined>(
      (best, row) => (!best || row.oilKg > best.oilKg ? row : best),
      undefined,
    )
  if (!top) {
    return { oilKg: now.oilKg }
  }

  return {
    oilKg: now.oilKg,
    best: { season: top.season, oilKg: top.oilKg },
    share: now.oilKg / top.oilKg,
  }
}

/**
 * Olives collected each year in one collection unit (the farm's main one): the amounts entered
 * on harvest work in that unit, by year. Other units are not counted, since how many of them
 * make one of these is not known.
 */
export function unitsBySeason(input: {
  entries: Pick<TaskEntry, 'date' | 'deletedAt' | 'taskTypeId' | 'quantities'>[]
  harvestTypeIds: Set<string>
  unitId: string
  /** A linked half unit counts with its full one (core/unitFamilies.ts). */
  units?: Unit[]
  seasonStartMonth?: number
}): Map<number, number> {
  const bySeason = new Map<number, number>()
  for (const entry of input.entries) {
    if (entry.deletedAt || !input.harvestTypeIds.has(entry.taskTypeId)) {
      continue
    }
    const amount = inShownUnits(entry.quantities ?? [], input.units)
      .filter((quantity) => quantity.unitId === input.unitId)
      .reduce((sum, quantity) => sum + quantity.amount, 0)
    if (amount > 0) {
      const season = seasonOf(entry.date, input.seasonStartMonth)
      bySeason.set(season, (bySeason.get(season) ?? 0) + amount)
    }
  }

  return bySeason
}
