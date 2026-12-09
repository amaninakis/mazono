import { CURRENCIES } from './locale'

/**
 * The currencies to choose from, named in the app language ("Euro (€)", "Turkish lira (₺)"),
 * with the grove's current one kept even if it is not in the usual list.
 */
export function currencyOptions(
  language: string,
  current?: string,
): { code: string; label: string }[] {
  const codes: string[] = [...CURRENCIES]
  if (current && !codes.includes(current)) {
    codes.push(current)
  }
  let names: Intl.DisplayNames | null = null
  try {
    names = new Intl.DisplayNames([language], { type: 'currency' })
  } catch {
    names = null
  }

  return codes.map((code) => {
    const name = names?.of(code) ?? code
    const label = name.charAt(0).toLocaleUpperCase(language) + name.slice(1)

    return { code, label: `${label} (${code})` }
  })
}
