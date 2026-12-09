import type { YieldFormat } from './types'

/** A number in the user's style; `minDecimals` pads (2 → "11,70", as on a mill's slip). */
export function formatNumber(
  value: number,
  locale: string,
  maxDecimals = 2,
  minDecimals = 0,
): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: Math.min(minDecimals, maxDecimals),
  }).format(value)
}

/**
 * Oil yield. 'ratio' gives 1/x where x = olives ÷ oil (e.g. 1/4.3);
 * 'percent' gives oil ÷ olives (e.g. 23.2%).
 */
export function formatYield(
  oliveKg: number,
  oilKg: number,
  format: YieldFormat,
  locale: string,
): string {
  if (!oliveKg || !oilKg) {
    return '–'
  }
  if (format === 'percent') {
    return new Intl.NumberFormat(locale, {
      style: 'percent',
      maximumFractionDigits: 1,
    }).format(oilKg / oliveKg)
  }

  return `1/${formatNumber(oliveKg / oilKg, locale, 1)}`
}

/**
 * Money in the user's number style and the grove's currency: "1.234,50 €" in Greek style,
 * "€1,234.50" in British style, "₺1.234,50" in Turkish. The number comes from the plain
 * number format, because some locales mix styles for currency (en-DE gives "1.234,5" but
 * "€1,234.50"); the symbol goes where the language puts it, after the number when a comma
 * is the decimal separator in English.
 */
export function formatMoney(value: number, locale: string, currency = 'EUR'): string {
  const { symbol, before, digits } = currencyLayout(locale, currency)
  const nf = new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  const abs = nf.format(Math.abs(value))
  const sign = value < 0 ? '−' : ''

  return before ? `${sign}${symbol}${abs}` : `${sign}${abs} ${symbol}`
}

/** The currency's short symbol, e.g. "€", "₺", "DT". */
export function currencySymbol(locale: string, currency = 'EUR'): string {
  return currencyLayout(locale, currency).symbol
}

const LOCAL_SYMBOLS: Record<string, string> = { TND: 'DT', MAD: 'DH', DZD: 'DA' }

function currencyLayout(
  locale: string,
  currency: string,
): { symbol: string; before: boolean; digits: number } {
  let parts: Intl.NumberFormatPart[]
  let digits = 2
  try {
    const format = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    })
    parts = format.formatToParts(1.5)
    digits = Math.min(format.resolvedOptions().maximumFractionDigits ?? 2, 2)
  } catch {
    return { symbol: currency, before: false, digits }
  }
  const symbolAt = parts.findIndex((part) => part.type === 'currency')
  const numberAt = parts.findIndex((part) => part.type === 'integer')
  const commaDecimal =
    new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === 'decimal')
      ?.value === ','
  const englishWithComma = locale.startsWith('en') && commaDecimal
  const local = locale.startsWith('ar') ? undefined : LOCAL_SYMBOLS[currency]
  const symbol = local ?? parts[symbolAt]?.value ?? currency

  return { symbol, before: symbolAt < numberAt && !englishWithComma, digits }
}

/**
 * Value-axis lines for a yield chart shown as ratios (1/x): at whole ratios such as 1/4, 1/5
 * and 1/6 (halves when the range is narrow), from low to high (yields as oil ÷ olives), with
 * the axis widened to the nearest whole ratio on each side. At most `most` lines.
 */
export function ratioTicks(
  low: number,
  high: number,
  most = 5,
): { range: [number, number]; ticks: number[] } {
  const top = Math.max(Math.floor(1 / high), 1) // smallest x: highest yield
  const bottom = Math.ceil(1 / Math.max(low, 0.01)) // largest x: lowest yield
  let xs: number[] = []
  for (let x = top; x <= bottom; x++) {
    xs.push(x)
  }
  if (xs.length < 3) {
    xs = []

    for (let x = top; x <= bottom + 1e-9; x += 0.5) {
      xs.push(x)
    }
  }
  const every = Math.ceil(xs.length / most)
  const kept = xs.filter((_, i) => i % every === 0)
  const ticks = kept.map((x) => 1 / x).sort((left, right) => left - right)

  return { range: [1 / bottom, 1 / top], ticks }
}

/**
 * A month's full name as it stands alone: «Ιανουάριος», not the «Ιανουαρίου» that Greek
 * dates use ("1 Ιανουαρίου") and that some browsers give for the month by itself.
 */
export function monthName(month: number, locale: string, year = 2024): string {
  return (
    new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
      .formatToParts(new Date(year, month - 1, 1))
      .find((part) => part.type === 'month')?.value ?? ''
  )
}
