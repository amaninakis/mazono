<script setup lang="ts">
import { useTranslation } from 'i18next-vue'
import { computed, ref } from 'vue'
import { formatMoney, formatNumber } from '../../core/format'
import { yearEconomics } from '../../core/reports'
import { priceLine } from '../../core/reportViews'
import { formatLocale } from '../../i18n'
import AppIcon from '../AppIcon.vue'
import { downloadCsv } from '../csv'
import { useFarm } from '../farm'
import SeasonBars from '../SeasonBars.vue'
import AnswerTile from './AnswerTile.vue'
import ChartCard from './ChartCard.vue'
import DetailsFold from './DetailsFold.vue'
import HowItWorks from './HowItWorks.vue'
import ReportHeader from './ReportHeader.vue'

/**
 * What each kilo of olive oil costs: what each kilo sold left after its cost, the cost, the
 * break-even price and the average price on one line, then year by year.
 */
type PriceMetric = 'cost' | 'breakEven' | 'price'

const { t: translate } = useTranslation()
const farm = useFarm()
const startMonth = computed(() => farm.value.settings.seasonStartMonth)

function eur(value: number) {
  return formatMoney(value, formatLocale.value)
}

function kg(value: number) {
  return `${formatNumber(value, formatLocale.value, 0)} ${translate('common.kg')}`
}

function perKg(price: number | undefined) {
  return price == null ? '–' : translate('reports.perKg', { price: eur(price) })
}

/** Oldest first. */
const years = computed(() =>
  yearEconomics(farm.value.transactions, farm.value.extractions, startMonth.value),
)
const newestFirst = computed(() => [...years.value].reverse())
const chosenYear = ref<number>()
const row = computed(
  () => years.value.find((each) => each.year === chosenYear.value) ?? newestFirst.value[0],
)
const line = computed(() => priceLine(row.value ?? {}))
/** The picker shows the year in view even before one is picked. */
const yearModel = computed({
  get: () => row.value?.year,
  set: (value: number | undefined) => (chosenYear.value = value),
})

const hero = computed(() => {
  const margin = line.value.marginPerKg
  if (margin != null) {
    return {
      label: translate(margin >= 0 ? 'reports.cost.left' : 'reports.cost.lost'),
      value: eur(Math.abs(margin)),
      good: margin >= 0,
    }
  }
  if (row.value?.costPerKg != null) {
    return { label: translate('reports.cost.costOnly'), value: eur(row.value.costPerKg) }
  }

  return undefined
})

/** Marks on the price line, from 0 € on the left to the highest price on the right. */
const marks = computed(() =>
  [
    {
      key: 'breakEven',
      at: line.value.breakEven,
      label: translate('reports.cost.breakEven'),
      price: row.value?.breakEvenPrice,
    },
    {
      key: 'cost',
      at: line.value.cost,
      label: translate('reports.cost.cost'),
      price: row.value?.costPerKg,
    },
    {
      key: 'price',
      at: line.value.price,
      label: translate('reports.cost.price'),
      price: row.value?.averagePrice,
    },
  ].filter((mark) => mark.at != null && mark.price != null),
)

const METRICS: PriceMetric[] = ['cost', 'breakEven', 'price']
const metric = ref<PriceMetric>('cost')
const PILLS: Record<PriceMetric, string> = {
  cost: 'reports.cost.pillCost',
  breakEven: 'reports.cost.pillBreakEven',
  price: 'reports.cost.pillPrice',
}
const bars = computed(() =>
  years.value.slice(-6).map((each) => {
    const value = {
      cost: each.costPerKg,
      breakEven: each.breakEvenPrice,
      price: each.averagePrice,
    }[metric.value]

    return {
      label: String(each.year),
      value: value ?? 0,
      valueText: value == null ? '–' : eur(value),
    }
  }),
)
const highlight = computed(() => {
  const index = years.value.slice(-6).findIndex((each) => each.year === row.value?.year)
  return index === -1 ? undefined : index
})

function exportCsv() {
  downloadCsv(
    'money',
    [
      translate('money.year'),
      translate('money.sales'),
      translate('money.otherIncome'),
      translate('money.income'),
      translate('money.expenses'),
      translate('money.net'),
      translate('reports.netOilOfSeason'),
      translate('reports.costPerKg'),
      translate('reports.breakEven'),
      translate('reports.averagePrice'),
    ],
    years.value.map((each) => [
      each.year,
      each.sales,
      each.otherIncome,
      each.income,
      each.expenses,
      each.net,
      each.netOilKg,
      each.costPerKg,
      each.breakEvenPrice,
      each.averagePrice,
    ]),
  )
}
</script>

<template>
  <ReportHeader :title="$t('reports.tab.money')" :question="$t('reports.question.money')">
    <select
      v-if="years.length > 1"
      v-model.number="yearModel"
      class="pill-select"
      :aria-label="$t('money.year')"
    >
      <option v-for="each in newestFirst" :key="each.year" :value="each.year">
        {{ each.year }}
      </option>
    </select>
  </ReportHeader>

  <template v-if="row">
    <section class="card price-line-card">
      <template v-if="hero">
        <span class="muted small">{{ hero.label }}</span>
        <strong class="price-hero" :class="{ good: hero.good }">≈ {{ hero.value }}</strong>
      </template>
      <div v-if="marks.length" class="price-line" aria-hidden="true">
        <span class="price-line-track"></span>
        <span
          v-if="line.cost != null && line.price != null && line.price > line.cost"
          class="price-line-profit"
          :style="{ left: `${line.cost * 100}%`, width: `${(line.price - line.cost) * 100}%` }"
        ></span>
        <span v-if="line.from > 0" class="price-line-end start">{{ eur(line.from) }}</span>
        <span v-if="line.from > 0" class="price-line-end end">{{ eur(line.to) }}</span>
        <span
          v-for="(mark, i) in marks"
          :key="mark.key"
          class="price-mark"
          :class="[mark.key, i % 2 ? 'below' : 'above']"
          :style="{ left: `${(mark.at ?? 0) * 100}%` }"
        >
          <span class="price-mark-text"
            >{{ mark.label }}<br /><strong>{{ eur(mark.price ?? 0) }}</strong></span
          >
        </span>
      </div>
      <ul v-if="marks.length" class="sr-only">
        <li v-for="mark in marks" :key="mark.key">
          {{ mark.label }}: {{ perKg(mark.price) }}
        </li>
      </ul>
      <p v-if="marks.length" class="muted small">
        {{ $t('reports.cost.lineNote') }}
        <template v-if="line.from > 0">
          · {{ $t('reports.cost.lineFrom', { price: eur(line.from) }) }}</template
        >
      </p>
    </section>

    <div class="answer-grid thirds">
      <AnswerTile :label="$t('reports.cost.expenses')" :value="eur(row.expenses)" />
      <AnswerTile :label="$t('reports.cost.otherIncome')" :value="eur(row.otherIncome)" />
      <AnswerTile
        :label="$t('reports.cost.netOil')"
        :value="row.netOilKg ? kg(row.netOilKg) : '–'"
      />
    </div>

    <ChartCard :title="$t('reports.cost.chartTitle')">
      <template #choices>
        <div class="chips tight" role="group" :aria-label="$t('reports.year.show')">
          <button
            v-for="each in METRICS"
            :key="each"
            type="button"
            class="chip small"
            :class="{ selected: metric === each }"
            :aria-pressed="metric === each"
            @click="metric = each"
          >
            {{ $t(PILLS[each]) }}
          </button>
        </div>
      </template>
      <SeasonBars :bars="bars" :title="$t(PILLS[metric])" :highlight="highlight" />
    </ChartCard>
  </template>

  <DetailsFold :title="$t('reports.cost.detailsEach')">
    <article v-for="each in newestFirst" :key="each.year" class="year-card">
      <h3>{{ each.year }}</h3>
      <dl class="lines">
        <div>
          <dt>{{ $t('money.income') }}</dt>
          <dd>{{ eur(each.income) }}</dd>
        </div>
        <div>
          <dt>{{ $t('reports.cost.otherIncome') }}</dt>
          <dd>{{ eur(each.otherIncome) }}</dd>
        </div>
        <div>
          <dt>{{ $t('money.expenses') }}</dt>
          <dd>− {{ eur(each.expenses) }}</dd>
        </div>
        <div class="total">
          <dt>{{ $t('money.net') }}</dt>
          <dd>{{ eur(each.net) }}</dd>
        </div>
        <div>
          <dt>{{ $t('reports.cost.netOil') }}</dt>
          <dd>{{ each.netOilKg ? kg(each.netOilKg) : '–' }}</dd>
        </div>
        <div>
          <dt>{{ $t('reports.costPerKg') }}</dt>
          <dd>{{ perKg(each.costPerKg) }}</dd>
        </div>
        <div>
          <dt>{{ $t('reports.breakEven') }}</dt>
          <dd>{{ perKg(each.breakEvenPrice) }}</dd>
        </div>
        <div v-if="each.averagePrice != null">
          <dt>{{ $t('reports.averagePrice') }}</dt>
          <dd>{{ perKg(each.averagePrice) }}</dd>
        </div>
      </dl>
    </article>
    <button type="button" class="btn ghost small" @click="exportCsv">
      <AppIcon name="download" :size="18" /> {{ $t('reports.csv') }}
    </button>
  </DetailsFold>

  <HowItWorks :notes="[$t('reports.moneyNote'), $t('reports.cost.howMargin')]" />
</template>
