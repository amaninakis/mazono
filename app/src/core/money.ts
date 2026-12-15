import type { ISODate, StorageLocation, Transaction, TransactionKind } from './types'
import { byNewest, seasonOf } from './dates'

function live<T extends { deletedAt?: number }>(rows: T[]) {
  return rows.filter((row) => !row.deletedAt)
}

function round2(value: number) {
  return Math.round(value * 100) / 100
}

/** A period for money totals: a harvest season, or a calendar year (for tax). */
export interface Period {
  kind: 'season' | 'year'
  year: number
}

export function inPeriod(date: ISODate, period: Period, seasonStartMonth = 3): boolean {
  return period.kind === 'year'
    ? Number(date.slice(0, 4)) === period.year
    : seasonOf(date, seasonStartMonth) === period.year
}

export interface MoneyTotals {
  /** Money received from oil sales (after fees). */
  sales: number
  /** Fees kept from oil sales. */
  salesFees: number
  salesKg: number
  otherIncome: number
  income: number
  expenses: number
  net: number
  /** € per category id (expenses and other income). */
  byCategory: Record<string, number>
  /** Average € per kg of the oil sold (price before fees). */
  averagePrice?: number
  /** The net result of only what counts in the tax estimate (see countsForTax). */
  taxableNet: number
}

/** Whether a sale, income or expense counts in the tax estimate (yes unless turned off). */
export function countsForTax(tx: Pick<Transaction, 'taxCounted'>): boolean {
  return tx.taxCounted !== false
}

/**
 * Whether a new entry should count in the tax estimate: as the last one with the same buyer,
 * business or source, else as the last one of the same category (expense or income type),
 * else yes.
 */
export function taxChoiceFor(
  transactions: Transaction[],
  kind: TransactionKind,
  party: string,
  categoryId?: string,
): boolean {
  const key = party.trim().toLowerCase()
  const sameKind = live(transactions)
    .filter((tx) => tx.kind === kind && tx.taxCounted != null)
    .sort((left, right) => (left.date < right.date ? 1 : -1))
  const sameParty = key
    ? sameKind.find((tx) => tx.party.trim().toLowerCase() === key)
    : undefined
  const sameCategory = categoryId
    ? sameKind.find((tx) => tx.categoryId === categoryId)
    : undefined

  return (sameParty ?? sameCategory)?.taxCounted ?? true
}

export function moneyTotals(
  transactions: Transaction[],
  period: Period,
  seasonStartMonth = 3,
): MoneyTotals {
  let salesGross = 0
  const totals: MoneyTotals = {
    sales: 0,
    salesFees: 0,
    salesKg: 0,
    otherIncome: 0,
    income: 0,
    expenses: 0,
    net: 0,
    byCategory: {},
    taxableNet: 0,
  }
  let taxable = 0

  for (const tx of live(transactions)) {
    if (!inPeriod(tx.date, period, seasonStartMonth)) {
      continue
    }
    if (countsForTax(tx)) {
      taxable += tx.kind === 'expense' ? -tx.amount : tx.amount
    }
    if (tx.kind === 'sale') {
      totals.sales += tx.amount
      totals.salesFees += tx.fee ?? 0
      salesGross += tx.amount + (tx.fee ?? 0)
      totals.salesKg += tx.kg ?? 0
    } else {
      if (tx.kind === 'income') {
        totals.otherIncome += tx.amount
      } else {
        totals.expenses += tx.amount
      }
      const categoryId = tx.categoryId ?? ''
      totals.byCategory[categoryId] = round2((totals.byCategory[categoryId] ?? 0) + tx.amount)
    }
  }
  totals.sales = round2(totals.sales)
  totals.salesFees = round2(totals.salesFees)
  totals.otherIncome = round2(totals.otherIncome)
  totals.expenses = round2(totals.expenses)
  totals.income = round2(totals.sales + totals.otherIncome)
  totals.net = round2(totals.income - totals.expenses)
  totals.taxableNet = round2(taxable)
  if (totals.salesKg > 0) {
    totals.averagePrice = round2(salesGross / totals.salesKg)
  }

  return totals
}

/** Estimated tax on a positive net result. */
export function taxEstimate(net: number, percent?: number) {
  return percent && net > 0 ? round2((net * percent) / 100) : 0
}

/** € per kg of the most recent oil sale (to value the oil still in stock). */
export function lastSalePrice(transactions: Transaction[]): number | undefined {
  return live(transactions)
    .filter((tx) => tx.kind === 'sale' && tx.pricePerKg)
    .sort(byNewest)[0]?.pricePerKg
}

/** The category last used with this business / buyer / source, so it can be filled in. */
export function categoryForParty(
  transactions: Transaction[],
  party: string,
  kind: TransactionKind,
): string | undefined {
  const key = party.trim().toLowerCase()
  if (!key) {
    return undefined
  }

  return live(transactions)
    .filter((tx) => tx.kind === kind && tx.categoryId && tx.party.trim().toLowerCase() === key)
    .sort((left, right) => (left.date < right.date ? 1 : -1))[0]?.categoryId
}

/** Past names for a kind of transaction, most used first (for autocomplete). */
export function partyNames(transactions: Transaction[], kind: TransactionKind): string[] {
  const count = new Map<string, number>()
  for (const tx of live(transactions)) {
    if (tx.kind === kind && tx.party.trim()) {
      count.set(tx.party.trim(), (count.get(tx.party.trim()) ?? 0) + 1)
    }
  }

  return [...count.entries()].sort((left, right) => right[1] - left[1]).map(([value]) => value)
}

/**
 * Where a sale takes oil from by default: the oldest season that still has oil at the main
 * place (the mill), otherwise the oldest season with oil anywhere.
 */
export function defaultSaleSource(
  stock: Record<number, Record<string, number>>,
  mainLocationId?: string,
): { vintage: number; locationId: string } | undefined {
  const vintages = Object.keys(stock)
    .map(Number)
    .sort((left, right) => left - right)
  if (mainLocationId) {
    for (const vintage of vintages) {
      if ((stock[vintage][mainLocationId] ?? 0) > 0) {
        return { vintage, locationId: mainLocationId }
      }
    }
  }

  for (const vintage of vintages) {
    const loc = Object.entries(stock[vintage]).find(([, kg]) => kg > 0)
    if (loc) {
      return { vintage, locationId: loc[0] }
    }
  }

  return undefined
}

export interface SaleFee {
  /** Euros, or a percentage of kg × price. */
  value: number
  kind: 'percent' | 'euro'
}

/** kg × price, the fee in euros, and the money received. */
export function saleAmounts(kg: number, pricePerKg: number, fee?: SaleFee) {
  return amountsFromTotal(round2(kg * pricePerKg), fee)
}

/** The fee in euros and the money received, from the sale's total before the fee. */
export function amountsFromTotal(total: number, fee?: SaleFee) {
  const gross = round2(total)
  let feeEur = 0
  if (fee?.value) {
    feeEur = fee.kind === 'percent' ? round2((gross * fee.value) / 100) : round2(fee.value)
  }

  return { gross, fee: feeEur, received: round2(gross - feeEur) }
}

/** The fee used in the last sale to this buyer, to fill in next time. */
export function feeForBuyer(transactions: Transaction[], party: string): SaleFee | undefined {
  const key = party.trim().toLowerCase()
  if (!key) {
    return undefined
  }
  const last = live(transactions)
    .filter((tx) => tx.kind === 'sale' && tx.party.trim().toLowerCase() === key)
    .sort((left, right) => (left.date < right.date ? 1 : -1))[0]
  if (!last?.fee) {
    return undefined
  }

  return last.feePercent != null
    ? { kind: 'percent', value: last.feePercent }
    : { kind: 'euro', value: last.fee }
}

/** Acidity of the most recent sale that recorded one, to suggest for the next sale. */
export function lastSaleAcidity(transactions: Transaction[]): number | undefined {
  return live(transactions)
    .filter((tx) => tx.kind === 'sale' && tx.acidity != null)
    .sort(byNewest)[0]?.acidity
}

/**
 * Oil in stock (kg) for the stock value, counting only the chosen places (all places when
 * `locationIds` is not given). `stock` is kg by vintage, then by place, as from stockLevels().
 */
export function stockForValue(
  stock: Record<number, Record<string, number>>,
  locationIds?: string[],
): number {
  const counted = locationIds ? new Set(locationIds) : undefined
  let kg = 0
  for (const byLocation of Object.values(stock)) {
    for (const [locationId, amount] of Object.entries(byLocation)) {
      if (!counted || counted.has(locationId)) {
        kg += amount
      }
    }
  }

  return kg
}

/** What the Money page shows: every entry, only income (sales too) or only expenses. */
export type MoneyShown = 'all' | 'income' | 'expense'

export interface CategoryBar {
  key: string
  name: string
  amount: number
  kind: 'income' | 'expense'
  /** Part of all the income, or of all the expenses, from 0 to 1. */
  share: number
  /** Length of the bar, from 0 to 1: the largest bar shown is full. */
  length: number
}

/**
 * The bars of "where the money came from and went": income first, then expenses, each
 * largest first. Shown together, all bars use one scale, so a small cost looks small
 * beside the oil sales.
 */
export function categoryBars(input: {
  income: { key: string; name: string; amount: number }[]
  expenses: { key: string; name: string; amount: number }[]
  shown: MoneyShown
}): CategoryBar[] {
  function rows(list: typeof input.income, kind: CategoryBar['kind']) {
    const total = list.reduce((sum, row) => sum + row.amount, 0)

    return list
      .filter((row) => row.amount > 0)
      .sort((left, right) => right.amount - left.amount)
      .map((row) => ({ ...row, kind, share: total ? row.amount / total : 0, length: 0 }))
  }
  const bars = [
    ...(input.shown === 'expense' ? [] : rows(input.income, 'income')),
    ...(input.shown === 'income' ? [] : rows(input.expenses, 'expense')),
  ]
  const largest = Math.max(0, ...bars.map((bar) => bar.amount))

  return bars.map((bar) => ({ ...bar, length: largest ? bar.amount / largest : 0 }))
}

/** One place's olive oil in stock and what it is worth. */
export interface PlaceValue {
  locationId: string
  kg: number
  pricePerKg: number
  value: number
  /**
   * Where the price comes from: the last sale from this place; else the last sale from
   * another store (not the mill), named by `priceFromId`; else the last sale of all.
   */
  priceFrom: 'here' | 'otherStore' | 'latest'
  priceFromId?: string
}

/**
 * What the olive oil in stock is worth, place by place: oil sold at the mill goes for less
 * than oil sold from home in small packages, so each place takes the price of its own last
 * sale. A store with no sale yet takes the last price from another store, and failing that
 * (or for the mill) the last price of all. Places without a price are left out.
 */
export function stockValueByPlace(input: {
  stock: Record<number, Record<string, number>>
  locationIds: string[]
  locations: StorageLocation[]
  transactions: Transaction[]
}): PlaceValue[] {
  const sales = live(input.transactions)
    .filter((tx) => tx.kind === 'sale' && tx.pricePerKg)
    .sort(byNewest)
  const mills = new Set(
    input.locations.filter((place) => place.builtin === 'mill').map((place) => place.id),
  )
  const latestStoreSale = sales.find((tx) => tx.locationId && !mills.has(tx.locationId))
  const latest = sales[0]
  const rows: PlaceValue[] = []
  for (const locationId of input.locationIds) {
    let kg = 0
    for (const byLocation of Object.values(input.stock)) {
      kg += byLocation[locationId] ?? 0
    }
    if (kg <= 0.05) {
      continue
    }
    const here = sales.find((tx) => tx.locationId === locationId)
    let price: { pricePerKg: number; priceFrom: PlaceValue['priceFrom']; priceFromId?: string }
    if (here?.pricePerKg) {
      price = { pricePerKg: here.pricePerKg, priceFrom: 'here' }
    } else if (!mills.has(locationId) && latestStoreSale?.pricePerKg) {
      price = {
        pricePerKg: latestStoreSale.pricePerKg,
        priceFrom: 'otherStore',
        priceFromId: latestStoreSale.locationId,
      }
    } else if (latest?.pricePerKg) {
      price = { pricePerKg: latest.pricePerKg, priceFrom: 'latest' }
    } else {
      continue
    }
    rows.push({ locationId, kg, value: kg * price.pricePerKg, ...price })
  }

  return rows
}

/* ---------- a sale from any two of kilos, price and total ---------- */

/** The three numbers of a sale as typed (null: empty, or left for the app to work out). */
export interface SaleNumbers {
  kg: number | null
  price: number | null
  total: number | null
}

export type SaleBox = keyof SaleNumbers

/** What each box would be if it were worked out from the other two. */
export interface SaleFixes {
  kg: number
  price: number
  total: number
}

export type SaleCheck =
  /** Fewer than two typed: nothing to work out yet. */
  | { state: 'incomplete' }
  /** Two typed, the third worked out (exactly, not rounded). */
  | { state: 'calculated'; box: SaleBox; values: { kg: number; price: number; total: number } }
  /** All three typed and they agree. */
  | { state: 'agree'; values: { kg: number; price: number; total: number } }
  /** All three typed and kilos × price is not the total: one has to change. */
  | { state: 'disagree'; product: number; fixes: SaleFixes }

/**
 * A sale needs two of kilos, price per kilo and total: the third follows. When all three are
 * typed they must agree, allowing for the price being rounded to the cent (half a cent a
 * kilo).
 */
export function checkSale(typed: SaleNumbers): SaleCheck {
  const kg = typed.kg && typed.kg > 0 ? typed.kg : null
  const price = typed.price && typed.price > 0 ? typed.price : null
  const total = typed.total && typed.total > 0 ? typed.total : null
  const count = [kg, price, total].filter((value) => value != null).length
  if (count < 2) {
    return { state: 'incomplete' }
  }
  if (kg != null && price != null && total != null) {
    const product = kg * price
    if (Math.abs(product - total) <= Math.max(0.01, kg * 0.005) + 1e-9) {
      return { state: 'agree', values: { kg, price, total } }
    }

    return {
      state: 'disagree',
      product: round2(product),
      fixes: { kg: total / price, price: total / kg, total: round2(product) },
    }
  }
  if (total == null) {
    return {
      state: 'calculated',
      box: 'total',
      values: { kg: kg!, price: price!, total: round2(kg! * price!) },
    }
  }
  if (price == null) {
    return {
      state: 'calculated',
      box: 'price',
      values: { kg: kg!, price: total / kg!, total },
    }
  }

  return { state: 'calculated', box: 'kg', values: { kg: total / price, price, total } }
}
