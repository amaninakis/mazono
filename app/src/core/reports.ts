import type { Extraction, Field, TaskEntry, Transaction, Unit } from './types'
import { addDays, seasonOf, seasonRange } from './dates'
import { moneyTotals } from './money'
import { netOil, oilByEntry, seasonTotals, unitWeights } from './oil'
import { inShownUnits } from './unitFamilies'

function live<T extends { deletedAt?: number }>(rows: T[]) {
  return rows.filter((row) => !row.deletedAt)
}

function round(value: number, decimals = 2) {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/* ---------- 1. field × season ---------- */

/** One field in one season. */
export interface FieldSeasonCell {
  /** Oil from this field's harvests, split from each extraction by olive weight (estimate). */
  oilKg: number
  netKg: number
  /**
   * Olives (kg) behind that oil: the same share of each extraction. Yield = oilKg ÷ oliveKg.
   */
  oliveKg: number
  /** Trees harvested (as entered), and harvested units per unit type. */
  trees: number
  units: Record<string, number>
  /**
   * Trees used for "per tree": harvested trees if entered, otherwise all trees in the field;
   * never more than the field has, even if more were logged.
   */
  perTreeOf: number
}

export interface FieldSeasonReport {
  /** Seasons with data, oldest first. */
  seasons: number[]
  rows: { field: Field; cells: Record<number, FieldSeasonCell> }[]
}

/**
 * Oil and harvest per field and season, to compare fields and spot alternate bearing.
 * Oil is the field's share of each extraction it went into, counted in the extraction's
 * season.
 */
export function fieldSeasonReport(
  fields: Field[],
  entries: TaskEntry[],
  extractions: Extraction[],
  units: Unit[],
  harvestTypeIds: Set<string>,
  seasonStartMonth = 3,
): FieldSeasonReport {
  const cells = new Map<string, Record<number, FieldSeasonCell>>()
  function cell(fieldId: string, season: number) {
    const byField = cells.get(fieldId) ?? {}
    cells.set(fieldId, byField)
    byField[season] ??= { oilKg: 0, netKg: 0, oliveKg: 0, trees: 0, units: {}, perTreeOf: 0 }

    return byField[season]
  }

  const entryById = new Map<string, TaskEntry>()
  for (const entry of live(entries)) {
    if (!harvestTypeIds.has(entry.taskTypeId)) {
      continue
    }
    entryById.set(entry.id, entry)
    const target = cell(entry.fieldId, seasonOf(entry.date, seasonStartMonth))
    target.trees += entry.trees ?? 0

    for (const quantity of inShownUnits(entry.quantities ?? [], units)) {
      target.units[quantity.unitId] = (target.units[quantity.unitId] ?? 0) + quantity.amount
    }
  }

  const weights = unitWeights(units, extractions)
  for (const extraction of live(extractions)) {
    const season = seasonOf(extraction.date, seasonStartMonth)
    for (const [entryId, oil] of Object.entries(oilByEntry(extraction, weights, units))) {
      const entry = entryById.get(entryId)
      if (!entry) {
        continue
      }
      const target = cell(entry.fieldId, season)
      target.oilKg += oil.oil
      target.netKg += oil.net
      target.oliveKg += oil.olives
    }
  }

  const seasons = new Set<number>()
  const rows: FieldSeasonReport['rows'] = []
  for (const field of [...fields].sort((left, right) => left.order - right.order)) {
    const byField = cells.get(field.id)
    if (!byField) {
      continue
    }

    for (const [season, target] of Object.entries(byField)) {
      seasons.add(Number(season))
      target.oilKg = round(target.oilKg, 1)
      target.netKg = round(target.netKg, 1)
      target.oliveKg = round(target.oliveKg, 1)
      const harvested = field.trees > 0 ? Math.min(target.trees, field.trees) : target.trees
      target.perTreeOf = harvested || field.trees
    }
    rows.push({ field, cells: byField })
  }

  return { seasons: [...seasons].sort((left, right) => left - right), rows }
}

/* ---------- 2. season totals over the years ---------- */

/**
 * Usual oil yields, as oil ÷ olives: about 7 kg of olives for 1 kg of oil (1/7, 14%) is a poor
 * yield, 4 kg (1/4, 25%) a very good one (common guidance: 3–7 kg per kg of oil; Koroneiki
 * 4–5 kg when harvested at the right time).
 */
export const USUAL_YIELD = { low: 1 / 7, high: 1 / 4 }

/**
 * Where a yield sits, from 0 (poor) to 1 (very good), on a fixed scale: the usual yields,
 * widened to the farm's own lowest and highest when those go further. So the same yield always
 * looks the same, and a good year shows as good everywhere instead of being compared only with
 * the other cells of the table.
 */
export function yieldShare(value: number, farmYields: number[]): number {
  const low = Math.min(USUAL_YIELD.low, ...farmYields)
  const high = Math.max(USUAL_YIELD.high, ...farmYields)

  return Math.min(1, Math.max(0, (value - low) / (high - low)))
}

export interface SeasonHistoryRow {
  season: number
  extractions: number
  oliveKg: number
  oilKg: number
  netKg: number
  chargesKg: number
}

/** Mill totals for every season with extractions, oldest first. */
export function seasonHistory(
  extractions: Extraction[],
  seasonStartMonth = 3,
): SeasonHistoryRow[] {
  const seasons = new Set(live(extractions).map((x) => seasonOf(x.date, seasonStartMonth)))

  return [...seasons]
    .sort((left, right) => left - right)
    .map((season) => {
      const totals = seasonTotals(extractions, season, seasonStartMonth)

      return {
        season,
        extractions: totals.count,
        oliveKg: round(totals.oliveKg, 1),
        oilKg: round(totals.oilKg, 1),
        netKg: round(totals.netKg, 1),
        // Charges are kept to two decimals.
        chargesKg: round(totals.chargesKg, 2),
      }
    })
}

/* ---------- 3. yield through the season ---------- */

export interface YieldPoint {
  season: number
  date: string
  /** Days since the season started, so seasons can be drawn on one axis. */
  day: number
  /** Oil ÷ olives (0.2 = 20%). */
  yield: number
  oliveKg: number
  oilKg: number
  acidity?: number
}

/** Yield of each extraction by date, grouped by season (newest season first). */
export function yieldThroughSeason(
  extractions: Extraction[],
  seasonStartMonth = 3,
): { season: number; points: YieldPoint[] }[] {
  const bySeason = new Map<number, YieldPoint[]>()
  for (const x of live(extractions)) {
    if (x.oliveKg <= 0 || x.oilKg <= 0) {
      continue
    }
    const season = seasonOf(x.date, seasonStartMonth)
    const [start] = seasonRange(season, seasonStartMonth)
    const points = bySeason.get(season) ?? []
    bySeason.set(season, points)
    points.push({
      season,
      date: x.date,
      day: daysBetween(start, x.date),
      yield: x.oilKg / x.oliveKg,
      oliveKg: x.oliveKg,
      oilKg: x.oilKg,
      acidity: x.acidity,
    })
  }

  return [...bySeason.entries()]
    .sort(([left], [right]) => right - left)
    .map(([season, points]) => ({
      season,
      points: points.sort((left, right) => left.day - right.day),
    }))
}

function daysBetween(from: string, to: string) {
  let days = 0
  let date = from
  // Seasons are at most a year long, so a simple count is fine (and safe across DST changes).
  while (date < to && days < 400) {
    date = addDays(date, 1)
    days += 1
  }

  return days
}

/* ---------- 4. economics per year ---------- */

export interface YearEconomics {
  year: number
  income: number
  sales: number
  otherIncome: number
  expenses: number
  net: number
  /** Net oil of the season that starts in this year (its costs are mostly this year's). */
  netOilKg: number
  /**
   * The one price to know: per kg of net oil, what selling it must bring for the year to
   * break even, i.e. (all expenses − all income other than olive oil sales) ÷ net oil.
   */
  breakEvenPrice?: number
  /** Average price of the oil sold this year (before fees). */
  averagePrice?: number
}

/**
 * Money per calendar year (as on the Money page), set against the oil of the season that
 * starts in that year: with an October start, the 2025 costs (pruning, spraying, harvest)
 * produce the 2025–26 oil.
 */
export function yearEconomics(
  transactions: Transaction[],
  extractions: Extraction[],
  seasonStartMonth = 3,
): YearEconomics[] {
  const netBySeason: Record<number, number> = {}
  for (const x of live(extractions)) {
    const season = seasonOf(x.date, seasonStartMonth)
    netBySeason[season] = (netBySeason[season] ?? 0) + netOil(x)
  }
  const years = new Set<number>([
    ...live(transactions).map((tx) => Number(tx.date.slice(0, 4))),
    ...Object.keys(netBySeason).map(Number),
  ])

  return [...years]
    .sort((left, right) => left - right)
    .map((year) => {
      const totals = moneyTotals(transactions, { kind: 'year', year }, seasonStartMonth)
      const netOilKg = round(netBySeason[year] ?? 0, 1)
      const row: YearEconomics = {
        year,
        income: totals.income,
        sales: totals.sales,
        otherIncome: totals.otherIncome,
        expenses: totals.expenses,
        net: totals.net,
        netOilKg,
        averagePrice: totals.averagePrice,
      }
      if (netOilKg > 0 && totals.expenses > 0) {
        row.breakEvenPrice = round(
          Math.max(totals.expenses - totals.otherIncome, 0) / netOilKg,
        )
      }

      return row
    })
}

/* ---------- CSV ---------- */

export type CsvValue = string | number | null | undefined

/**
 * A CSV file that spreadsheets open correctly: numbers use the app's decimal separator, and
 * the columns are separated by ";" when the decimal separator is a comma (as Greek Excel
 * expects), "," otherwise.
 */
export function toCsv(header: string[], rows: CsvValue[][], locale: string): string {
  const decimal =
    new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === 'decimal')
      ?.value ?? '.'
  const separator = decimal === ',' ? ';' : ','
  function cellText(value: CsvValue) {
    if (value == null) {
      return ''
    }
    const text =
      typeof value === 'number' ? String(round(value, 3)).replace('.', decimal) : value
    const needsQuotes = text.includes(separator) || text.includes('"') || text.includes('\n')

    return needsQuotes ? `"${text.replaceAll('"', '""')}"` : text
  }

  return [header, ...rows].map((row) => row.map(cellText).join(separator)).join('\r\n')
}
