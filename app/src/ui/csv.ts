import type { CsvValue } from '../core/reports'
import { toCsv } from '../core/reports'
import { formatLocale } from '../i18n'

/** Tells Excel the file is UTF-8, so Greek text shows correctly. */
const BYTE_ORDER_MARK = '﻿'

/** Saves a table as `mazono-<name>.csv`, for a spreadsheet. */
export function downloadCsv(name: string, header: string[], rows: CsvValue[][]) {
  const csv = `${BYTE_ORDER_MARK}${toCsv(header, rows, formatLocale.value)}`
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = `mazono-${name}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}
