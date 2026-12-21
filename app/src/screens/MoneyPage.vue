<script setup lang="ts">
import type { MoneyShown, Period, PlaceValue } from '../core/money'
import type { Transaction, TransactionKind } from '../core/types'
import { useTranslation } from 'i18next-vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { byNewest, parseISODate, todayISO } from '../core/dates'
import { formatMoney, formatNumber } from '../core/format'
import {
  categoryBars,
  inPeriod,
  lastSalePrice,
  moneyTotals,
  stockForValue,
  stockValueByPlace,
  taxEstimate,
} from '../core/money'
import { isUntrackedSale, stockLevels, trackedVintages } from '../core/oil'
import { currencyPref, dateLocale, formatLocale, showKg, showPerKg } from '../i18n'
import AppIcon from '../ui/AppIcon.vue'
import { canDo, categoryName, locationName, useFarm } from '../ui/farm'
import OilDrop from '../ui/OilDrop.vue'
import { moneyPeriod } from '../ui/periods'
import { vSlidingMark } from '../ui/slidingMark'
import YearPicker from '../ui/YearPicker.vue'

const { t: translate } = useTranslation()
const farm = useFarm()
const router = useRouter()
const startMonth = computed(() => farm.value.settings.seasonStartMonth)

function eur(value: number) {
  return formatMoney(value, formatLocale.value, currencyPref.value)
}

/** Kilos (saved) in the unit shown, kilos or pounds. */
function kgFmt(value: number) {
  return formatNumber(showKg(value), formatLocale.value, 1)
}

/** A price per kilo, per unit shown. */
function perKgMoney(value: number) {
  return eur(showPerKg(value))
}

function day(isoDate: string) {
  return new Intl.DateTimeFormat(dateLocale.value, {
    day: 'numeric',
    month: 'short',
  }).format(parseISODate(isoDate))
}

/* ---------- period: calendar year ---------- */
const today = todayISO()
function yearOf(isoDate: string) {
  return Number(isoDate.slice(0, 4))
}
const years = computed(() =>
  [...new Set([yearOf(today), ...farm.value.transactions.map((x) => yearOf(x.date))])].sort(
    (left, right) => right - left,
  ),
)
const shownYear = computed({
  get: () => moneyPeriod.year ?? yearOf(today),
  set: (value: number) => (moneyPeriod.year = value),
})
const period = computed<Period>(() => ({
  kind: 'year',
  year: moneyPeriod.year ?? yearOf(today),
}))

/* ---------- totals ---------- */
const totals = computed(() =>
  moneyTotals(farm.value.transactions, period.value, startMonth.value),
)
const tax = computed(() =>
  taxEstimate(totals.value.taxableNet, farm.value.settings.taxPercent),
)
const stock = computed(() =>
  stockLevels(
    farm.value.extractions,
    farm.value.stockMovements,
    startMonth.value,
    farm.value.transactions,
  ),
)
const anyStock = computed(() => stockForValue(stock.value) > 0.05)
/** Places whose oil counts for the stock value (all, unless the user chose some). */
const valueLocations = computed(() =>
  farm.value.locations
    .filter((location) => !location.deletedAt && !location.archived)
    .sort((left, right) => left.order - right.order),
)
const counted = computed(
  () => farm.value.settings.stockValueLocations ?? valueLocations.value.map((x) => x.id),
)
const placeValues = computed(() =>
  stockValueByPlace({
    stock: stock.value,
    locationIds: counted.value,
    locations: farm.value.locations,
    transactions: farm.value.transactions,
  }),
)
const stockValueTotal = computed(() =>
  placeValues.value.reduce((sum, row) => sum + row.value, 0),
)

function placeName(id?: string) {
  const location = farm.value.locations.find((x) => x.id === id)
  return location ? locationName(translate, location) : ''
}

function priceNote(row: PlaceValue) {
  if (row.priceFrom === 'here') {
    return translate('money.priceHere')
  }
  if (row.priceFrom === 'otherStore') {
    return translate('money.priceFrom', { place: placeName(row.priceFromId) })
  }

  return translate('money.priceLatest')
}

function toggleValueLocation(id: string) {
  const next = counted.value.includes(id)
    ? counted.value.filter((x) => x !== id)
    : [...counted.value, id]
  const all = valueLocations.value.every((location) => next.includes(location.id))
  void farm.value.repo.updateSettings({ stockValueLocations: all ? undefined : next })
}
const lastPrice = computed(() => lastSalePrice(farm.value.transactions))

function categoryRows(kind: 'expense' | 'income') {
  return Object.entries(totals.value.byCategory)
    .map(([id, amount]) => ({
      category: farm.value.categories.find((x) => x.id === id),
      amount,
    }))
    .filter(
      (row) => (row.category ? row.category.kind === kind : kind === 'expense') && row.amount,
    )
    .map((row) => ({
      name: row.category
        ? categoryName(translate, row.category)
        : translate('money.uncategorised'),
      amount: row.amount,
    }))
    .sort((left, right) => right.amount - left.amount)
}
const expenseRows = computed(() => categoryRows('expense'))
const incomeRows = computed(() => categoryRows('income'))

/* ---------- what is shown: all, income or expenses ---------- */
const shown = computed<MoneyShown>({
  get: () => moneyPeriod.shown,
  set: (value) => (moneyPeriod.shown = value),
})
const yearEntries = computed(() =>
  farm.value.transactions.filter((x) => inPeriod(x.date, period.value, startMonth.value)),
)
function isShown(kind: TransactionKind) {
  if (shown.value === 'all') {
    return true
  }

  return shown.value === 'expense' ? kind === 'expense' : kind !== 'expense'
}
const tabs = computed(() =>
  (['all', 'income', 'expense'] as const).map((id) => ({
    id,
    label: translate(
      { all: 'money.all', income: 'money.income', expense: 'money.expenses' }[id],
    ),
    count: yearEntries.value.filter(
      (x) => id === 'all' || (id === 'expense' ? x.kind === 'expense' : x.kind !== 'expense'),
    ).length,
  })),
)
const bars = computed(() =>
  categoryBars({
    income: [
      { key: 'sales', name: translate('money.sales'), amount: totals.value.sales },
      ...incomeRows.value.map((row) => ({ key: row.name, ...row })),
    ],
    expenses: expenseRows.value.map((row) => ({ key: row.name, ...row })),
    shown: shown.value,
  }),
)
const barsTitle = computed(() =>
  translate(
    { all: 'money.barsAll', income: 'money.barsIncome', expense: 'money.barsExpense' }[
      shown.value
    ],
  ),
)
function percent(share: number) {
  return `${formatNumber(share * 100, formatLocale.value, 0)}%`
}

function signed(value: number) {
  return `${value < 0 ? '−' : '+'} ${eur(Math.abs(value))}`
}

/* ---------- list ---------- */
const list = computed(() => yearEntries.value.filter((x) => isShown(x.kind)).sort(byNewest))
const tracked = computed(() =>
  trackedVintages(farm.value.extractions, farm.value.settings.seasonStartMonth),
)
function detail(x: Transaction) {
  if (x.kind === 'sale') {
    let base = `${kgFmt(x.kg ?? 0)} ${translate('common.kg')} × ${perKgMoney(x.pricePerKg ?? 0)}`
    if (x.fee) {
      base += ` · ${translate('money.feeLine', { fee: eur(x.fee) })}`
    }

    return isUntrackedSale(x, tracked.value)
      ? `${base} · ${translate('tx.notFromStock')}`
      : base
  }
  const category = farm.value.categories.find((y) => y.id === x.categoryId)

  return category ? categoryName(translate, category) : ''
}

function icon(kind: TransactionKind) {
  return { sale: '', income: '＋', expense: '−' }[kind]
}

/** Read-only for people who may only see the Money page. */
const canEditMoney = computed(() => canDo(farm.value, 'money', 'change'))
const canEditSettings = computed(() => canDo(farm.value, 'settings', 'change'))

/*
 * The tax estimate is off until someone sets a % (tax rules differ by country). Once the year
 * has money in it, whoever may change the settings sees a quiet line offering it, until they
 * set it or hide the line (remembered on this device, per grove).
 */
const taxPromptKey = computed(() => `mazono.taxPromptHidden.${farm.value.settings.farmId}`)
const taxPromptHidden = ref(readTaxPromptHidden())

function readTaxPromptHidden() {
  try {
    return localStorage.getItem(taxPromptKey.value) === '1'
  } catch {
    return false
  }
}

watch(taxPromptKey, () => (taxPromptHidden.value = readTaxPromptHidden()))

function hideTaxPrompt() {
  taxPromptHidden.value = true

  try {
    localStorage.setItem(taxPromptKey.value, '1')
  } catch {
    // private browsing: hidden until the app is closed
  }
}

const showTaxPrompt = computed(
  () =>
    !farm.value.settings.taxPercent &&
    canEditSettings.value &&
    !taxPromptHidden.value &&
    Boolean(totals.value.income || totals.value.expenses),
)
</script>

<template>
  <main class="page money">
    <header class="page-head">
      <h1>{{ $t('nav.money') }}</h1>
    </header>

    <div class="row-between period-bar">
      <span class="muted">{{ $t('money.yearHint') }}</span>
      <YearPicker v-model="shownYear" :years="years" :label="$t('money.year')" />
    </div>

    <div v-if="canEditMoney" class="add-row">
      <button type="button" class="btn small" @click="router.push('/money/new/expense')">
        − {{ $t('money.addExpense') }}
      </button>
      <button type="button" class="btn small" @click="router.push('/money/new/sale')">
        <OilDrop /> {{ $t('money.addSale') }}
      </button>
      <button type="button" class="btn small" @click="router.push('/money/new/income')">
        + {{ $t('money.addIncome') }}
      </button>
    </div>

    <section class="card money-summary">
      <span class="muted small">{{ $t('money.netOfYear', { year: period.year }) }}</span>
      <strong class="money-net" :class="totals.net < 0 ? 'neg' : 'pos'">{{
        signed(totals.net)
      }}</strong>
      <div v-if="totals.income || totals.expenses" class="money-split" aria-hidden="true">
        <span class="in" :style="{ flexGrow: totals.income }"></span>
        <span class="out" :style="{ flexGrow: totals.expenses }"></span>
      </div>
      <div class="money-split-legend">
        <div>
          <span class="swatch in" aria-hidden="true"></span> {{ $t('money.income') }}
          <strong>{{ eur(totals.income) }}</strong>
        </div>
        <div>
          <span class="swatch out" aria-hidden="true"></span> {{ $t('money.expenses') }}
          <strong>{{ eur(totals.expenses) }}</strong>
        </div>
      </div>
      <p v-if="showTaxPrompt" class="tax-prompt small">
        <RouterLink to="/settings/money">{{ $t('money.taxPrompt') }}</RouterLink>
        <button
          type="button"
          class="tax-prompt-hide"
          :aria-label="$t('money.taxPromptHide')"
          @click="hideTaxPrompt"
        >
          <AppIcon name="clear" :size="18" />
        </button>
      </p>
      <div
        v-if="farm.settings.taxPercent || (anyStock && lastPrice)"
        class="money-summary-lines small"
      >
        <template v-if="farm.settings.taxPercent">
          <span v-if="tax !== 0" class="row-between">
            <span class="muted">{{
              $t('money.afterTaxPercent', {
                percent: formatNumber(farm.settings.taxPercent, formatLocale, 1),
              })
            }}</span>
            <strong>{{ eur(totals.net - tax) }}</strong>
          </span>
          <span v-if="tax === 0" class="muted">{{
            $t('money.taxNone', {
              percent: formatNumber(farm.settings.taxPercent, formatLocale, 1),
              amount: eur(0),
            })
          }}</span>
          <span v-else class="muted"
            >{{
              $t('money.tax', {
                percent: formatNumber(farm.settings.taxPercent, formatLocale, 1),
              })
            }}
            − {{ eur(tax)
            }}<template v-if="totals.taxableNet !== totals.net">
              · {{ $t('money.taxBase', { amount: eur(totals.taxableNet) }) }}</template
            ></span
          >
        </template>
        <template v-if="anyStock && lastPrice">
          <span class="row-between">
            <span class="muted">{{ $t('money.stockValue') }}</span>
            <strong>≈ {{ eur(stockValueTotal) }}</strong>
          </span>
          <span v-for="row in placeValues" :key="row.locationId" class="stock-place">
            <span class="row-between">
              <span>{{ placeName(row.locationId) }}</span>
              <span>{{ eur(row.value) }}</span>
            </span>
            <span class="muted"
              >{{
                $t('money.stockPlaceLine', {
                  kg: kgFmt(row.kg),
                  price: perKgMoney(row.pricePerKg),
                })
              }}
              · {{ priceNote(row) }}</span
            >
          </span>
        </template>
      </div>
      <div
        v-if="anyStock && lastPrice && valueLocations.length > 1 && canEditSettings"
        class="value-places"
      >
        <span class="muted small">{{ $t('money.stockValueCounts') }}</span>
        <div class="chips tight">
          <button
            v-for="location in valueLocations"
            :key="location.id"
            type="button"
            class="chip small"
            :class="{ selected: counted.includes(location.id) }"
            :aria-pressed="counted.includes(location.id)"
            @click="toggleValueLocation(location.id)"
          >
            {{ locationName(translate, location) }}
          </button>
        </div>
      </div>
    </section>

    <div
      v-sliding-mark="{ selector: 'button.selected' }"
      class="money-tabs part-tabs"
      role="tablist"
      :aria-label="$t('money.kindOfEntry')"
    >
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        :class="{ selected: shown === tab.id }"
        :aria-selected="shown === tab.id"
        @click="shown = tab.id"
      >
        {{ tab.label }} {{ tab.count }}
      </button>
    </div>

    <section v-if="bars.length" class="card money-bars">
      <h2>{{ barsTitle }}</h2>
      <ul class="category-bars">
        <li v-for="bar in bars" :key="`${bar.kind}-${bar.key}`" :class="bar.kind">
          <div class="row-between">
            <span>{{ bar.name }}</span>
            <span
              ><strong
                >{{ shown === 'all' ? (bar.kind === 'income' ? '+ ' : '− ') : ''
                }}{{ eur(bar.amount) }}</strong
              >
              <small class="muted">{{ percent(bar.share) }}</small></span
            >
          </div>
          <div class="category-bar-track" aria-hidden="true">
            <span :style="{ width: `${bar.length * 100}%` }"></span>
          </div>
          <small v-if="bar.key === 'sales' && totals.salesKg" class="muted">
            {{ $t('money.soldKg', { kg: kgFmt(totals.salesKg) }) }} ·
            {{ $t('money.averagePrice', { price: perKgMoney(totals.averagePrice ?? 0) }) }}
            <template v-if="totals.salesFees">
              · {{ $t('money.feeLine', { fee: eur(totals.salesFees) }) }}</template
            >
          </small>
        </li>
      </ul>
    </section>

    <section class="card money-list">
      <p v-if="!list.length" class="muted">{{ $t('money.noTransactions') }}</p>
      <ul v-else class="list tx-list">
        <li v-for="x in list" :key="x.id">
          <button
            type="button"
            class="tx-row"
            :class="[x.kind, { readonly: !canEditMoney }]"
            @click="canEditMoney && router.push(`/money/${x.id}`)"
          >
            <span class="tx-icon" aria-hidden="true">
              <OilDrop v-if="x.kind === 'sale'" />
              <template v-else>{{ icon(x.kind) }}</template>
            </span>
            <span class="tx-text">
              <strong>{{ x.party || detail(x) }}</strong>
              <small class="muted"
                >{{ day(x.date)
                }}<template v-if="x.party && detail(x)"> · {{ detail(x) }}</template
                ><template v-if="farm.settings.taxPercent && x.taxCounted === false">
                  · {{ $t('money.notForTax') }}</template
                ></small
              >
            </span>
            <span class="tx-amount"
              >{{ x.kind === 'expense' ? '−' : '+' }} {{ eur(x.amount) }}</span
            >
          </button>
        </li>
      </ul>
    </section>
  </main>
</template>
