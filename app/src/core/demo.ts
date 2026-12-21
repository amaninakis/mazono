import type {
  Allocation,
  Category,
  ChargeType,
  Extraction,
  FarmSettings,
  Field,
  ISODate,
  Language,
  Mill,
  StockMovement,
  StorageLocation,
  TaskEntry,
  TaskType,
  Transaction,
  Unit,
} from './types'
import { addDays, monthOf, parseISODate, seasonOf, toISODate } from './dates'
import { BUILTIN_CATEGORIES, BUILTIN_LOCATIONS, BUILTIN_TASKS } from './defaults'
import { BACKUP_FORMAT } from './names'
import { regionDefaults } from './regionDefaults'

/*
 * The example grove of the online demo (GitHub Pages): a made-up grove with four fields and
 * three years of work, pressings, sales and expenses, so every page and report has something
 * to show. It follows the real calendar: during the harvest months the current harvest is
 * under way up to today, and the rest of the year shows that year's work so far and the last
 * harvest. The same day always gives the same grove. Names come from the translations.
 */

/** The made-up names, in the app's language (the `demo` texts). */
export interface DemoNames {
  grove: string
  fields: [string, string, string, string]
  mills: [string, string]
  buyers: [string, string]
  sack: string
  sacks: string
  halfSack: string
  halfSacks: string
  sprayingTask: string
  fertilizer: string
  fuelParty: string
  suppliesParty: string
  labourParty: string
  subsidyParty: string
}

export interface DemoGrove {
  format: string
  version: number
  exportedAt: string
  farm: { id: string; name: string; createdAt: number }
  settings: FarmSettings
  fields: Field[]
  units: Unit[]
  taskTypes: TaskType[]
  entries: TaskEntry[]
  mills: Mill[]
  chargeTypes: ChargeType[]
  locations: StorageLocation[]
  extractions: Extraction[]
  stockMovements: StockMovement[]
  categories: Category[]
  transactions: Transaction[]
}

/** The money of the demo and how its prices compare with euros. */
const CURRENCY: Partial<Record<Language, { code: string; perEuro: number }>> = {
  tr: { code: 'TRY', perEuro: 45 },
  ar: { code: 'TND', perEuro: 3.4 },
}

/**
 * Each year is different: an "on" year, an "off" year and a good one (olive trees alternate).
 */
const YEARS = [
  { crop: 1, price: 4.6, yieldRatio: 5.4 },
  { crop: 0.7, price: 7.9, yieldRatio: 5.9 },
  { crop: 1.15, price: 5.8, yieldRatio: 4.9 },
]

const FIELD_TREES = [140, 85, 60, 110]
/** Trees of the last field still to harvest this year: fewer than any day's work. */
const TREES_LEFT = 9
const totalTrees = FIELD_TREES.reduce((sum, trees) => sum + trees, 0)

/** A small seeded random number generator (mulberry32), so the demo is the same every time. */
function randomFrom(seed: number) {
  let state = seed >>> 0

  return function next(): number {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

function round(value: number, decimals = 1): number {
  const scale = 10 ** decimals
  return Math.round(value * scale) / scale
}

function isSunday(date: ISODate): boolean {
  return parseISODate(date).getDay() === 0
}

/** The working day on or before a date (no Sundays). */
function workdayBefore(date: ISODate): ISODate {
  return isSunday(date) ? addDays(date, -1) : date
}

/** The same day some years earlier (29 February becomes the 28th). */
function yearsBefore(date: ISODate, years: number): ISODate {
  const moved = `${Number(date.slice(0, 4)) - years}${date.slice(4)}`
  return moved.endsWith('-02-29') ? `${moved.slice(0, 8)}28` : moved
}

/** The next working day on or after a date (no Sundays). */
function workday(date: ISODate): ISODate {
  return isSunday(date) ? addDays(date, 1) : date
}

/** Ids that are the same for the same grove, so a reset gives back the same records. */
function idMaker(prefix: string) {
  let count = 0

  return function nextId(): string {
    count++
    const hex = count.toString(16).padStart(12, '0')

    return `${prefix}-0000-4000-8000-${hex}`
  }
}

export function demoGrove(input: {
  language: Language
  today: ISODate
  names: DemoNames
}): DemoGrove {
  const { language, today, names } = input
  const random = randomFrom(20_261_113)
  const farmId = '0d3e0000-0000-4000-8000-000000000000'
  const nextId = idMaker('0d3e0001')
  const updatedAt = parseISODate(today).getTime()
  const base = { farmId, updatedAt }
  const money = CURRENCY[language] ?? { code: 'EUR', perEuro: 1 }

  function amount(euros: number): number {
    return round(euros * money.perEuro, 2)
  }

  /* ---------- the grove ---------- */

  const fields: Field[] = names.fields.map((name, order) => ({
    ...base,
    id: nextId(),
    name,
    trees: FIELD_TREES[order],
    archived: false,
    order,
  }))
  const sack: Unit = {
    ...base,
    id: nextId(),
    name: names.sack,
    pluralName: names.sacks,
    isDefault: true,
    archived: false,
  }
  const halfSack: Unit = {
    ...base,
    id: nextId(),
    name: names.halfSack,
    pluralName: names.halfSacks,
    halfOf: sack.id,
    isDefault: false,
    archived: false,
  }
  const taskTypes: TaskType[] = BUILTIN_TASKS.map((task, order) => ({
    ...base,
    ...task,
    id: nextId(),
    name: task.builtin,
    archived: false,
    order,
  }))
  const spraying: TaskType = {
    ...base,
    id: nextId(),
    name: names.sprayingTask,
    color: '#c23b4e',
    icon: '🐛',
    inputKind: 'done',
    activeMonths: [6, 7, 8, 9],
    archived: false,
    order: taskTypes.length,
  }
  taskTypes.push(spraying)
  const task = Object.fromEntries(
    taskTypes.filter((type) => type.builtin).map((type) => [type.builtin, type.id]),
  ) as Record<'harvest' | 'pruning' | 'fertilizer' | 'weeding', string>
  const mills: Mill[] = names.mills.map((name) => ({
    ...base,
    id: nextId(),
    name,
    archived: false,
  }))
  // What a new grove would start with where the language is spoken (core/regionDefaults.ts).
  const region = regionDefaults(language === 'el')
  const chargeTypes: ChargeType[] = region.charges.map((builtin, order) => ({
    ...base,
    id: nextId(),
    builtin,
    name: builtin,
    defaultPercent: builtin === 'millFee' ? 8 : undefined,
    archived: false,
    order,
  }))
  const locations: StorageLocation[] = BUILTIN_LOCATIONS.map((builtin, order) => ({
    ...base,
    id: nextId(),
    builtin,
    name: builtin,
    archived: false,
    order,
  }))
  const [atMill, atHome] = locations
  const builtinCategories = {
    expense: BUILTIN_CATEGORIES.expense,
    income: region.incomeCategories,
  }
  const categories: Category[] = (['expense', 'income'] as const).flatMap((kind) =>
    builtinCategories[kind].map((builtin, order) => ({
      ...base,
      id: nextId(),
      kind,
      builtin,
      name: builtin,
      archived: false,
      order,
    })),
  )
  const category = Object.fromEntries(
    categories.map((item) => [item.builtin, item.id]),
  ) as Record<string, string>

  const entries: TaskEntry[] = []
  const extractions: Extraction[] = []
  const stockMovements: StockMovement[] = []
  const transactions: Transaction[] = []

  /** Only what has happened by today goes in. */
  function happened(date: ISODate): boolean {
    return date <= today
  }

  function work(entry: Omit<TaskEntry, 'id' | 'farmId' | 'updatedAt'>) {
    if (happened(entry.date)) {
      entries.push({ ...base, id: nextId(), ...entry })
    }
  }

  function pay(transaction: Omit<Transaction, 'id' | 'farmId' | 'updatedAt'>) {
    if (happened(transaction.date)) {
      transactions.push({ ...base, id: nextId(), ...transaction })
    }
  }

  /* ---------- three years ---------- */

  // The current harvest ends yesterday, a few trees short of done, whatever the month: the
  // farming year starts about nine months before today, so it holds the whole harvest.
  const yesterday = workdayBefore(addDays(today, -1))
  const seasonStart = `${addDays(today, -270).slice(0, 7)}-01`
  const seasonStartMonth = Number(seasonStart.slice(5, 7))
  const thisSeason = seasonOf(today, seasonStartMonth)
  const harvestMonths = new Set<number>()
  for (const [index, year] of YEARS.entries()) {
    const yearsAgo = YEARS.length - 1 - index
    const season = thisSeason - yearsAgo
    const start = yearsBefore(seasonStart, yearsAgo)
    const isCurrent = yearsAgo === 0

    // Spring: pruning, fertiliser and weeding; summer: spraying for the olive fly.
    for (const [order, field] of fields.entries()) {
      const pruned = workday(addDays(start, 1 + order * 6 + Math.floor(random() * 4)))
      const firstPart = Math.round(field.trees * (0.5 + random() * 0.2))
      work({
        date: pruned,
        fieldId: field.id,
        taskTypeId: task.pruning,
        trees: firstPart,
        fieldFinished: false,
        workers: 2,
        hours: 7,
      })
      work({
        date: workday(addDays(pruned, 2)),
        fieldId: field.id,
        taskTypeId: task.pruning,
        trees: field.trees - firstPart,
        fieldFinished: true,
        workers: 2,
        hours: 6,
      })
      work({
        date: workday(addDays(start, 19 + order * 2)),
        fieldId: field.id,
        taskTypeId: task.fertilizer,
        product: names.fertilizer,
        amount: Math.ceil(field.trees / 25),
        amountUnit: 'bags',
        fieldFinished: true,
        workers: 1,
        hours: 3,
      })
      work({
        date: workday(addDays(start, 52 + order * 3)),
        fieldId: field.id,
        taskTypeId: task.weeding,
        fieldFinished: true,
        workers: 1,
        hours: 5,
      })

      for (const daysIn of [125, 185]) {
        work({
          date: workday(addDays(start, daysIn + order)),
          fieldId: field.id,
          taskTypeId: spraying.id,
          fieldFinished: true,
          workers: 1,
          hours: 2,
        })
      }
    }
    pay({
      date: addDays(start, 14),
      kind: 'expense',
      party: names.suppliesParty,
      categoryId: category.supplies,
      amount: amount(Math.ceil(totalTrees / 25) * 28),
    })
    pay({
      date: addDays(start, 118),
      kind: 'income',
      party: names.subsidyParty,
      categoryId: category.subsidy,
      amount: amount(1180 + Math.round(random() * 200)),
    })
    /*
     * The harvest: field after field, about 18 trees a day, ending on the same day of the
     * year as this year's. This year the last field keeps a few trees, fewer than a usual
     * day's, so saving the next harvest day as the app fills it in finishes the harvest.
     */
    const days: { field: Field; trees: number; finished: boolean }[] = []
    for (const [order, field] of fields.entries()) {
      const isLast = order === fields.length - 1
      let left = field.trees - (isCurrent && isLast ? TREES_LEFT : 0)
      while (left > 0) {
        const trees = Math.min(left, 14 + Math.floor(random() * 9))
        left -= trees
        days.push({ field, trees, finished: left === 0 && !(isCurrent && isLast) })
      }
    }
    const dates: ISODate[] = []
    let day = yearsBefore(yesterday, yearsAgo)
    for (const _ of days) {
      day = workdayBefore(day)
      dates.unshift(day)
      day = addDays(day, -1)
    }
    pay({
      date: addDays(dates[0], -15),
      kind: 'expense',
      party: names.suppliesParty,
      categoryId: category.supplies,
      amount: amount(165),
    })
    const harvestDays: TaskEntry[] = []
    const harvestOver = !isCurrent
    for (const [i, { field, trees, finished }] of days.entries()) {
      const date = dates[i]
      if (isCurrent) {
        harvestMonths.add(Number(date.slice(5, 7)))
      }
      // About two thirds of a sack a tree, more in a good year; some days end with a half sack.
      const sacks = trees * year.crop * (0.55 + random() * 0.25)
      const whole = Math.max(1, Math.floor(sacks))
      const quantities = [{ unitId: sack.id, amount: whole }]
      if (sacks - whole >= 0.5) {
        quantities.push({ unitId: halfSack.id, amount: 1 })
      }
      const entry: TaskEntry = {
        ...base,
        id: nextId(),
        date,
        fieldId: field.id,
        taskTypeId: task.harvest,
        trees,
        quantities,
        fieldFinished: finished,
        workers: 4,
        hours: 8,
      }
      entries.push(entry)
      harvestDays.push(entry)
    }

    /* To the mill every five harvest days, the last visit once the harvest is over. */
    const KG_PER_SACK = 48
    let soldFromMill = 0
    let keptAtHome = 0
    for (let i = 0; i < harvestDays.length; i += 5) {
      const batch = harvestDays.slice(i, i + 5)
      const date = workday(addDays(batch.at(-1)!.date, 1))
      // A short last batch waits at home until the harvest is over.
      if (!happened(date) || (batch.length < 5 && !harvestOver)) {
        break
      }
      const allocations: Allocation[] = batch.map((entry) => ({
        entryId: entry.id,
        quantities: entry.quantities ?? [],
      }))
      const sacksIn = batch.reduce(
        (sum, entry) =>
          sum +
          (entry.quantities ?? []).reduce(
            (total, quantity) =>
              total + quantity.amount * (quantity.unitId === halfSack.id ? 0.5 : 1),
            0,
          ),
        0,
      )
      const oliveKg = Math.round(sacksIn * (KG_PER_SACK + random() * 4 - 2))
      // Later in the season the olives give a little more olive oil.
      const ratio =
        year.yieldRatio - (i / Math.max(harvestDays.length, 1)) * 0.6 + random() * 0.3
      const oilKg = round(oliveKg / ratio)
      const fee = round(oilKg * 0.08)
      const net = oilKg - fee
      const home = keptAtHome < 160 ? Math.min(round(net * 0.4), 160 - keptAtHome) : 0
      keptAtHome += home
      extractions.push({
        ...base,
        id: nextId(),
        date,
        millId: mills[i % 15 === 10 ? 1 : 0].id,
        receiptNo: String(1200 + extractions.length * 7),
        oliveKg,
        oilKg,
        acidity: round(0.22 + random() * 0.35, 2),
        charges: [{ chargeTypeId: chargeTypes[0].id, kg: fee }],
        storage: [
          ...(home > 0 ? [{ locationId: atHome.id, kg: home }] : []),
          { locationId: atMill.id, kg: round(net - home) },
        ],
        allocations,
      })
      soldFromMill += round(net - home)
      pay({
        date: addDays(date, 2),
        kind: 'expense',
        party: names.fuelParty,
        categoryId: category.fuel,
        amount: amount(45 + Math.round(random() * 30)),
      })
    }

    // Wages, once a week during the harvest.
    for (let i = 0; i < harvestDays.length; i += 6) {
      const week = harvestDays.slice(i, i + 6)
      pay({
        date: week.at(-1)!.date,
        kind: 'expense',
        party: names.labourParty,
        categoryId: category.labour,
        amount: amount(week.length * 3 * 55),
      })
    }

    // Selling what was left at the mill, in two goes; olive oil from home for the family.
    if (soldFromMill > 0) {
      const lastPressing = extractions.at(-1)!.date
      const sales = [
        { date: workday(addDays(lastPressing, 10)), share: 0.55, buyer: names.buyers[0] },
        { date: workday(addDays(lastPressing, 75)), share: 0.35, buyer: names.buyers[1] },
      ]

      for (const sale of sales) {
        const kg = Math.round(soldFromMill * sale.share)
        const pricePerKg = amount(year.price + random() * 0.4 - 0.2)
        pay({
          date: sale.date,
          kind: 'sale',
          party: sale.buyer,
          amount: round(kg * pricePerKg, 2),
          kg,
          pricePerKg,
          vintage: season,
          locationId: atMill.id,
        })
      }

      for (const date of [addDays(lastPressing, 45), addDays(lastPressing, 190)]) {
        if (happened(date) && keptAtHome > 0) {
          stockMovements.push({
            ...base,
            id: nextId(),
            date,
            vintage: season,
            kind: 'ownUse',
            fromLocationId: atHome.id,
            kg: 40,
          })
        }
      }
    }
  }

  // The harvest is the task of these months, so the app offers it first today.
  const harvestType = taskTypes.find((type) => type.id === task.harvest)!
  harvestType.activeMonths = [
    ...new Set([...harvestType.activeMonths, ...harvestMonths, monthOf(today)]),
  ].sort((first, second) => first - second)

  const settings: FarmSettings = {
    farmId,
    updatedAt,
    language,
    yieldFormat: 'ratio',
    currency: money.code,
    seasonStartMonth,
    // Off, as in a new installation (the labour expense in Money still shows).
    labourEnabled: false,
    setupDone: true,
  }

  return {
    format: BACKUP_FORMAT,
    version: 3,
    exportedAt: toISODate(parseISODate(today)),
    farm: {
      id: farmId,
      name: names.grove,
      createdAt: parseISODate(yearsBefore(seasonStart, 2)).getTime(),
    },
    settings,
    fields,
    units: [sack, halfSack],
    taskTypes,
    entries: entries.sort((first, second) => first.date.localeCompare(second.date)),
    mills,
    chargeTypes,
    locations,
    extractions,
    stockMovements,
    categories,
    transactions,
  }
}
