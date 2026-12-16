import type { DateOrderPref, FarmSettings, NumberStyle, YieldFormat } from './types'
import { formatChoices } from './locale'

/**
 * How numbers, dates and the olive oil yield are written: each person's own choice, kept on
 * their phone like the language. What is saved never changes, only how it is shown, so people
 * in the same grove can see them differently. Until someone chooses, the grove's choice holds
 * (set in setup, and by whoever may change the grove's settings when they choose on their
 * phone).
 */
export interface DisplayChoices {
  numberStyle?: NumberStyle
  dateOrder?: DateOrderPref
  yieldFormat?: YieldFormat
}

const NUMBER_STYLES: readonly NumberStyle[] = ['auto', 'comma', 'point', 'space']
const DATE_ORDERS: readonly DateOrderPref[] = ['auto', 'dmy', 'mdy', 'ymd']
const YIELD_FORMATS: readonly YieldFormat[] = ['ratio', 'percent']

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.find((item) => item === value)
}

/** The choices saved on this phone; anything missing or not understood is left out. */
export function readDisplayChoices(saved: string | null): DisplayChoices {
  let parsed: unknown
  try {
    parsed = saved ? JSON.parse(saved) : undefined
  } catch {
    return {}
  }
  if (!parsed || typeof parsed !== 'object') {
    return {}
  }

  const record = parsed as Record<string, unknown>
  const choices: DisplayChoices = {}
  const numberStyle = oneOf(record.numberStyle, NUMBER_STYLES)
  const dateOrder = oneOf(record.dateOrder, DATE_ORDERS)
  const yieldFormat = oneOf(record.yieldFormat, YIELD_FORMATS)
  if (numberStyle) {
    choices.numberStyle = numberStyle
  }
  if (dateOrder) {
    choices.dateOrder = dateOrder
  }
  if (yieldFormat) {
    choices.yieldFormat = yieldFormat
  }

  return choices
}

/** What this phone shows: its own choice where it made one, else the grove's. */
export function shownDisplay(
  phone: DisplayChoices,
  grove:
    Pick<FarmSettings, 'dateFormat' | 'numberStyle' | 'dateOrder' | 'yieldFormat'> | undefined,
): Required<DisplayChoices> {
  const groveFormats = formatChoices(grove)

  return {
    numberStyle: phone.numberStyle ?? groveFormats.numberStyle,
    dateOrder: phone.dateOrder ?? groveFormats.dateOrder,
    yieldFormat: phone.yieldFormat ?? grove?.yieldFormat ?? 'ratio',
  }
}
