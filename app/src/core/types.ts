/**
 * Domain types shared by the UI, the local database and (later) the sync server.
 * Every record carries `farmId` so one installation can host many farms.
 * Quantities are stored in base units; formatting happens only in the UI.
 */

export type ISODate = string // 'YYYY-MM-DD'

export interface BaseRecord {
  id: string // UUID, created on the device so records can be made offline
  farmId: string
  updatedAt: number // ms epoch of the last change; the newest change wins when syncing
  deletedAt?: number // soft delete, so deletions can sync
  /** Who logged it (username), set by the server for work, productions, money and moves. */
  createdBy?: string
}

export interface Farm {
  id: string
  name: string
  createdAt: number
  /** Set by the database on every change (see trackChanges). */
  updatedAt?: number
}

export type YieldFormat = 'ratio' | 'percent'
export type Language = 'en' | 'el' | 'es' | 'it' | 'pt' | 'tr' | 'fr' | 'ar'
/** Date and number style: Greek (15/11/2026, 1.234,5), British, American, or detected. */
export type DateFormat = 'auto' | 'GR' | 'GB' | 'US'
/** How numbers are written: 1.234,5 (comma), 1,234.5 (point), 1 234,5 (space), or detected. */
export type NumberStyle = 'auto' | 'comma' | 'point' | 'space'
/** How numeric dates are written: 15/11/2026, 11/15/2026, 2026-11-15, or detected. */
export type DateOrderPref = 'auto' | 'dmy' | 'mdy' | 'ymd'
/** What weights are shown and typed in; always saved in kilos. */
export type WeightUnit = 'kg' | 'lb'

export interface FarmSettings {
  farmId: string
  /** Set by the database on every change (see trackChanges). */
  updatedAt?: number
  language: Language
  yieldFormat: YieldFormat
  /** The old combined setting, read only when the two below are not set. */
  dateFormat?: DateFormat
  numberStyle?: NumberStyle
  dateOrder?: DateOrderPref
  /** ISO code of the grove's money, e.g. 'EUR' or 'TRY'. Euros when not set. */
  currency?: string
  /** Kilos or pounds on screen. Kilos when not set. */
  weightUnit?: WeightUnit
  /** Optional tax estimate, % of a positive net result. */
  taxPercent?: number
  seasonStartMonth: number // 1-12, default 3 (March)
  /** Places whose oil counts for the stock value on the Money page; all when not set. */
  stockValueLocations?: string[]
  labourEnabled: boolean
  /**
   * Fields appear in the order each task was done in during earlier years (see
   * learnedFieldOrder) instead of the order set in Settings. Off when not set.
   */
  learnedFieldOrder?: boolean
  /** The home page shows olive oil after the mill's charges. All the oil made when not set. */
  homeOilNet?: boolean
  setupDone: boolean
}

export interface Field extends BaseRecord {
  name: string
  trees: number // 0 = unknown
  notes?: string
  archived: boolean
  order: number
}

export interface Unit extends BaseRecord {
  name: string
  /** Plural form, used for amounts above one ("8,5 τσουβάλια"). Optional. */
  pluralName?: string
  /** Optional user estimate in kg. The app will refine it from extractions (v0.2). */
  approxKg?: number
  /**
   * The unit this one is half of ("Μισό τσουβάλι" of "Τσουβάλι"). Then both count as one:
   * 1 half sack is ½ sack in every total and weight (core/unitFamilies.ts).
   */
  halfOf?: string
  isDefault: boolean
  archived: boolean
}

/** How a task type collects its data. */
export type InputKind = 'harvest' | 'trees' | 'quantity' | 'done'

export type BuiltinTask = 'harvest' | 'pruning' | 'fertilizer' | 'weeding'

export interface TaskType extends BaseRecord {
  /** Set for the four built-in types; their name comes from translations. */
  builtin?: BuiltinTask
  name: string // used for custom types (and as fallback)
  color: string
  icon: string
  inputKind: InputKind
  activeMonths: number[] // 1-12
  archived: boolean
  order: number
}

export interface UnitAmount {
  unitId: string
  amount: number
}

export interface TaskEntry extends BaseRecord {
  date: ISODate
  fieldId: string
  taskTypeId: string
  trees?: number // harvest, pruning, quantity kinds
  quantities?: UnitAmount[] // harvest kind
  product?: string // quantity kind
  amount?: number // quantity kind
  amountUnit?: string // quantity kind: kg, bags, L
  fieldFinished: boolean
  workers?: number // labour module
  hours?: number // labour module
  notes?: string
}

/* ---------- v0.2: mill, oil and stock ---------- */

export type BuiltinCharge = 'millFee' | 'bugSpraying' | 'vat'

/** A charge the mill keeps in oil (mill fee, bug spraying, VAT…). */
export interface ChargeType extends BaseRecord {
  builtin?: BuiltinCharge
  name: string
  /** % of the oil extracted, used to pre-fill the kg. Optional. */
  defaultPercent?: number
  archived: boolean
  order: number
}

export type BuiltinLocation = 'mill' | 'home'

/** Where oil is kept (at the mill, at home…). */
export interface StorageLocation extends BaseRecord {
  builtin?: BuiltinLocation
  name: string
  archived: boolean
  order: number
}

export interface Mill extends BaseRecord {
  name: string
  archived: boolean
}

export interface ChargeAmount {
  chargeTypeId: string
  kg: number
}

export interface StoredAmount {
  locationId: string
  kg: number
}

/** Part (or all) of a harvest entry's units that went into an extraction. */
export interface Allocation {
  entryId: string
  quantities: UnitAmount[]
}

/** One mill visit. Its stored oil is the stock coming in, tagged with the season (vintage). */
export interface Extraction extends BaseRecord {
  date: ISODate
  millId?: string
  receiptNo?: string
  oliveKg: number
  oilKg: number
  acidity?: number
  charges: ChargeAmount[]
  storage: StoredAmount[]
  allocations: Allocation[]
  notes?: string
}

export type StockMovementKind = 'transfer' | 'ownUse' | 'sale'

/** Oil leaving a location (own use, sale) or moving between locations. */
export interface StockMovement extends BaseRecord {
  date: ISODate
  /** Season start year of the oil (its vintage). */
  vintage: number
  kind: StockMovementKind
  fromLocationId: string
  toLocationId?: string // transfers only
  kg: number
  notes?: string
}

/* ---------- v0.3: money ---------- */

export type TransactionKind = 'expense' | 'sale' | 'income'

export type BuiltinCategory =
  | 'fuel'
  | 'supplies'
  | 'equipment'
  | 'labour'
  | 'transport'
  | 'otherExpense'
  | 'subsidy'
  | 'vatRefund'
  | 'otherIncome'

/** Expense or income category (sales need none). */
export interface Category extends BaseRecord {
  kind: 'expense' | 'income'
  builtin?: BuiltinCategory
  name: string
  archived: boolean
  order: number
}

/** Money in or out. An oil sale also takes its kg out of stock. */
export interface Transaction extends BaseRecord {
  date: ISODate
  kind: TransactionKind
  /** Business, buyer or source, e.g. "Kalogridis fuel", "Agrocoop", "ΟΠΕΚΕΠΕ". */
  party: string
  categoryId?: string
  /** Euros. For a sale: the money received, i.e. kg × price per kg minus any fee. */
  amount: number
  // sales
  kg?: number
  pricePerKg?: number
  /** Fee kept from a sale (e.g. the mill's 1% transaction fee), in euros. */
  fee?: number
  /** Set when the fee was entered as a percentage of kg × price. */
  feePercent?: number
  vintage?: number
  locationId?: string
  /** Acidity % of the oil sold (optional). */
  acidity?: number
  /**
   * Whether it counts in the tax estimate (Settings → Money). Not set on older records and
   * when no tax estimate is used: it counts.
   */
  taxCounted?: boolean
  // expenses
  invoiceNo?: string
  fieldId?: string
  notes?: string
}
