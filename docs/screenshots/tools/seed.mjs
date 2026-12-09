// Demo grove for Mazono screenshots. Usage: node seed.mjs en|el > demo-en.json
import { randomUUID } from 'node:crypto'
const lang = process.argv[2] ?? 'en'
const el = lang === 'el'
let s = 20261209
function rnd() { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
const between = (a, b) => a + rnd() * (b - a)
const id = () => randomUUID()
const farmId = id()
const NOW = Date.UTC(2026, 11, 9, 12)
const base = (extra) => ({ id: id(), farmId, updatedAt: NOW, ...extra })
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const round = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n

const farm = { id: farmId, name: el ? 'Ελαιώνας Κρήτης' : 'Cretan Grove', createdAt: NOW }
const settings = {
  farmId, language: lang, yieldFormat: 'ratio', seasonStartMonth: 3, labourEnabled: false,
  setupDone: true, currency: 'EUR', weightUnit: 'kg', learnedFieldOrder: true,
  numberStyle: el ? 'comma' : 'point', dateOrder: 'dmy',
}

const fieldDefs = [
  ['Livadi', 'Λιβάδι', 120], ['Agios Georgios', 'Άγιος Γεώργιος', 85], ['Kamara', 'Καμάρα', 60],
  ['Vrysi', 'Βρύση', 140], ['Plagia', 'Πλαγιά', 95], ['Kato Rema', 'Κάτω Ρέμα', 50],
]
const fields = fieldDefs.map(([en, gr, trees], order) =>
  base({ name: el ? gr : en, trees, archived: false, order }))

const sack = base({ name: el ? 'Τσουβάλι' : 'Sack', pluralName: el ? 'Τσουβάλια' : 'Sacks', approxKg: 38, isDefault: true, archived: false })
const crate = base({ name: el ? 'Τελάρο' : 'Crate', pluralName: el ? 'Τελάρα' : 'Crates', approxKg: 20, isDefault: false, archived: false })
const units = [sack, crate]

const builtins = [
  ['harvest', 'harvest', '#2f6b3a', '🫒', [10, 11, 12, 1]],
  ['pruning', 'trees', '#b5651d', '✂️', [1, 2, 3, 4]],
  ['fertilizer', 'quantity', '#3a6ea5', '🧪', [2, 3, 10, 11]],
  ['weeding', 'done', '#8e5ea2', '🌿', [3, 4, 5, 6, 9]],
]
const taskTypes = builtins.map(([b, kind, color, icon, months], order) =>
  base({ builtin: b, name: b, color, icon, inputKind: kind, activeMonths: months, archived: false, order }))
const T = Object.fromEntries(taskTypes.map((t) => [t.builtin, t]))

const chargeTypes = ['millFee', 'bugSpraying', 'vat'].map((b, order) =>
  base({ builtin: b, name: b, archived: false, order, ...(b === 'millFee' ? { defaultPercent: 3 } : {}) }))
const locations = ['mill', 'home'].map((b, order) => base({ builtin: b, name: b, archived: false, order }))
const LOC = { mill: locations[0], home: locations[1] }
const CH = Object.fromEntries(chargeTypes.map((c) => [c.builtin, c]))
const mills = [base({ name: el ? 'Ελαιοτριβείο Αγίου Νικολάου' : 'St Nicholas Olive Mill', archived: false })]

const catKeys = {
  expense: ['fuel', 'supplies', 'equipment', 'labour', 'transport', 'otherExpense'],
  income: ['subsidy', 'vatRefund', 'otherIncome'],
}
const categories = Object.entries(catKeys).flatMap(([kind, list]) =>
  list.map((b, order) => base({ kind, builtin: b, name: b, archived: false, order })))
const C = Object.fromEntries(categories.map((c) => [c.builtin, c]))

// ---- seasons -------------------------------------------------------------------
// [year, kg olives per tree, oil yield]  (olive trees alternate: strong, weak, strong…)
const seasons = [[2023, 31, 0.205], [2024, 19, 0.185], [2025, 33, 0.212], [2026, 26, 0.201]]
const entries = []
const extractions = []
const movements = []
const transactions = []
const addDays = (y, m, d, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) }

for (const [year, kgPerTree, yieldRatio] of seasons) {
  const current = year === 2026
  // spring + summer work
  fields.forEach((f, i) => {
    entries.push(base({ date: addDays(year, 2, 6 + i * 2, 0), fieldId: f.id, taskTypeId: T.pruning.id, trees: f.trees, fieldFinished: true }))
    entries.push(base({ date: addDays(year, 3, 18 + i, 0), fieldId: f.id, taskTypeId: T.fertilizer.id, product: el ? 'Σύνθετο 20-10-10' : 'NPK 20-10-10', amount: round(f.trees * 0.6, 0), amountUnit: 'kg', fieldFinished: true }))
    entries.push(base({ date: addDays(year, 5, 6 + i * 3, 0), fieldId: f.id, taskTypeId: T.weeding.id, fieldFinished: true }))
  })
  // harvest: walk the fields in order, 3 days a week from Nov 8
  const harvestDays = []
  let day = addDays(year, 11, 8, 0)
  while (harvestDays.length < 26) {
    const dow = new Date(day).getUTCDay()
    if ([1, 2, 4, 5, 6].includes(dow)) harvestDays.push(day)
    day = addDays(+day.slice(0, 4), +day.slice(5, 7), +day.slice(8, 10), 1)
  }
  const today = '2026-12-08'
  let fi = 0
  let left = fields.map((f) => f.trees)
  const harvests = []
  for (const date of harvestDays) {
    if (fi >= fields.length) break
    if (current && date > today) break
    const f = fields[fi]
    const trees = Math.min(left[fi], Math.round(between(22, 34)))
    const kg = trees * kgPerTree * between(0.9, 1.1)
    const sacks = Math.round(kg / 38 * 2) / 2
    left[fi] -= trees
    const done = left[fi] === 0
    const e = base({ date, fieldId: f.id, taskTypeId: T.harvest.id, trees, quantities: [{ unitId: sack.id, amount: sacks }], fieldFinished: done })
    entries.push(e); harvests.push(e)
    if (done) fi++
  }
  // pressings: every ~6 harvest days
  const batches = []
  for (let i = 0; i < harvests.length; i += 6) batches.push(harvests.slice(i, i + 6))
  const lastFull = current ? batches.length - 1 : batches.length // current season: last batch not yet pressed
  batches.slice(0, lastFull).forEach((batch, b) => {
    const date = addDays(+batch.at(-1).date.slice(0, 4), +batch.at(-1).date.slice(5, 7), +batch.at(-1).date.slice(8, 10), 2)
    const oliveKg = Math.round(batch.reduce((a, e) => a + e.quantities[0].amount * 38, 0) * between(0.97, 1.03))
    const oilKg = round(oliveKg * yieldRatio * between(0.97, 1.03), 1)
    const fee = round(oilKg * 0.03, 1), bug = b === 0 ? round(oilKg * 0.005, 1) : 0
    const net = round(oilKg - fee - bug, 1)
    const toHome = Math.round(net * 0.4)
    extractions.push(base({
      date, millId: mills[0].id, receiptNo: String(1200 + year % 100 * 7 + b * 13), oliveKg, oilKg,
      acidity: round(between(0.2, 0.5), 1),
      charges: [{ chargeTypeId: CH.millFee.id, kg: fee }, ...(bug ? [{ chargeTypeId: CH.bugSpraying.id, kg: bug }] : [])],
      storage: [{ locationId: LOC.mill.id, kg: round(net - toHome, 1) }, { locationId: LOC.home.id, kg: toHome }],
      allocations: batch.map((e) => ({ entryId: e.id, quantities: e.quantities.map((q) => ({ ...q })) })),
    }))
  })
}

// stock movements + money --------------------------------------------------------
const net = (v) => extractions.filter((x) => +x.date.slice(0, 4) === v).reduce((a, x) => a + (x.oilKg - x.charges.reduce((s, c) => s + c.kg, 0)), 0)
for (const v of [2023, 2024, 2025]) {
  const total = net(v)
  const sold1 = Math.round(total * 0.46 / 10) * 10, sold2 = Math.round(total * 0.28 / 10) * 10
  const price = { 2023: 8.4, 2024: 9.9, 2025: 6.6 }[v]
  const buyers = el ? ['Αγροτικός Συνεταιρισμός', 'Ελαιοπωλείο Κρήτης'] : ['Cretan Olive Co-op', 'Harbour Deli']
  ;[[sold1, buyers[0], `${v + 1}-01-16`, price, LOC.mill], [sold2, buyers[1], `${v + 1}-03-04`, price + 0.3, LOC.home]].forEach(([kg, party, date, p, loc]) => {
    const fee = round(kg * p * 0.01, 2)
    transactions.push(base({ date, kind: 'sale', party, kg, pricePerKg: p, fee, feePercent: 1, amount: round(kg * p - fee, 2), vintage: v, locationId: loc.id }))
  })
  movements.push(base({ date: `${v + 1}-12-20`.replace(String(v + 1), String(v)), vintage: v, kind: 'ownUse', fromLocationId: LOC.home.id, kg: 25, notes: el ? 'Δώρα' : 'Gifts' }))
}
// current vintage: a small early sale and a transfer
movements.push(base({ date: '2026-12-02', vintage: 2026, kind: 'transfer', fromLocationId: LOC.mill.id, toLocationId: LOC.home.id, kg: 120 }))
movements.push(base({ date: '2026-12-05', vintage: 2026, kind: 'ownUse', fromLocationId: LOC.home.id, kg: 15, notes: el ? 'Δώρο' : 'Gift' }))
const kg26 = 150
transactions.push(base({ date: '2026-12-06', kind: 'sale', party: el ? 'Ελαιοπωλείο Κρήτης' : 'Harbour Deli', kg: kg26, pricePerKg: 7.2, fee: round(kg26 * 7.2 * 0.01, 2), feePercent: 1, amount: round(kg26 * 7.2 * 0.99, 2), vintage: 2026, locationId: LOC.home.id }))

for (const year of [2023, 2024, 2025, 2026]) {
  const x = (m, d, party, cat, amount, extra = {}) => transactions.push(base({ date: iso(year, m, d), kind: 'expense', party, categoryId: C[cat].id, amount, ...extra }))
  x(2, 11, el ? 'Καύσιμα Καλογεράκης' : 'Kalogerakis Fuel', 'fuel', round(between(60, 95), 2))
  x(3, 20, el ? 'Γεωπονικά Ηράκλειο' : 'Heraklion Agri Supplies', 'supplies', round(between(380, 460), 2), { invoiceNo: String(4100 + year % 100) })
  x(4, 12, el ? 'Μηχανήματα Δοξάκης' : 'Doxakis Machinery', 'equipment', round(between(140, 260), 2))
  x(11, 14, el ? 'Εργάτες συγκομιδής' : 'Harvest crew', 'labour', round(between(1100, 1500), 2))
  if (year < 2026 || true) x(11, 28, el ? 'Μεταφορές Κρήτης' : 'Crete Transport', 'transport', round(between(90, 150), 2))
  transactions.push(base({ date: iso(year, 10, 20), kind: 'income', party: el ? 'ΟΠΕΚΕΠΕ' : 'Basic payment scheme', categoryId: C.subsidy.id, amount: round(between(1500, 1900), 2) }))
}

const out = {
  format: 'mazono-export', version: 3, exportedAt: new Date(NOW).toISOString(),
  farm, settings, fields, units, taskTypes, entries, mills, chargeTypes, locations,
  extractions, stockMovements: movements, categories, transactions,
}
process.stdout.write(JSON.stringify(out))
const stats = { entries: entries.length, extractions: extractions.length, tx: transactions.length }
console.error(lang, JSON.stringify(stats))
for (const v of [2023, 2024, 2025, 2026]) console.error(v, 'olives', Math.round(extractions.filter(x=>+x.date.slice(0,4)===v).reduce((a,x)=>a+x.oliveKg,0)), 'net oil', Math.round(net(v)))
