<script setup lang="ts">
import type { CumulativeMetric, CurvePoint } from '../core/yearReport'
import { useTranslation } from 'i18next-vue'
import { computed, ref } from 'vue'
import {
  addDays,
  parseISODate,
  seasonLabel,
  seasonOf,
  seasonRange,
  todayISO,
} from '../core/dates'
import { formatNumber, formatYield } from '../core/format'
import { harvestFinished } from '../core/landing'
import { percentChange } from '../core/reportViews'
import { inShownUnits } from '../core/unitFamilies'
import { inSentence, unitLabel } from '../core/units'
import {
  averageCurve,
  cumulativeCurves,
  dayOfSeason,
  harvestDaysByDay,
  oilEstimate,
  oliveEstimate,
  valueOnDay,
  yearSummary,
} from '../core/yearReport'
import { dateLocale, formatLocale, showKg, yieldFormatPref } from '../i18n'
import CumulativeChart from './CumulativeChart.vue'
import { taskName, useFarm } from './farm'
import { seasonMonthTicks } from './monthTicks'
import AnswerTile from './report/AnswerTile.vue'
import ChartCard from './report/ChartCard.vue'
import DetailsFold from './report/DetailsFold.vue'
import HowItWorks from './report/HowItWorks.vue'
import ReportHeader from './report/ReportHeader.vue'
import TaskIcon from './TaskIcon.vue'

/**
 * How this farming year is going: olive oil, olives, trees and harvest days so far, with how
 * they compare with an earlier year (or the average) by the same day, and a chart of the
 * running totals. The weigh-ins, estimates and work per day are under Details.
 */
const { t: translate } = useTranslation()
const farm = useFarm()
const startMonth = computed(() => farm.value.settings.seasonStartMonth)
const today = todayISO()
const season = computed(() => seasonOf(today, startMonth.value))
const todayDay = computed(() => dayOfSeason(today, startMonth.value))
/** Every field in use has its harvest finished this farming year. */
const harvestDone = computed(() =>
  harvestFinished({
    today,
    entries: farm.value.entries,
    fields: farm.value.fields,
    taskTypes: farm.value.taskTypes,
    seasonStartMonth: startMonth.value,
  }),
)

const harvestTypeIds = computed(
  () =>
    new Set(
      farm.value.taskTypes
        .filter((type) => type.inputKind === 'harvest' && !type.deletedAt)
        .map((type) => type.id),
    ),
)

const summary = computed(() =>
  yearSummary({
    season: season.value,
    entries: farm.value.entries,
    units: farm.value.units,
    extractions: farm.value.extractions,
    fields: farm.value.fields,
    taskTypes: farm.value.taskTypes,
    seasonStartMonth: startMonth.value,
  }),
)

function fmt(value: number, decimals = 0) {
  return formatNumber(value, formatLocale.value, decimals)
}

/** Kilos (saved) in the unit shown, with the unit. */
function kg(value: number) {
  return `${fmt(showKg(value))} ${translate('common.kg')}`
}

function unitById(id: string) {
  return farm.value.units.find((unit) => unit.id === id)
}

function unitName(unitId: string, amount: number) {
  return inSentence(unitLabel(unitById(unitId), amount))
}

function unitAmount(unitId: string, amount: number, decimals = 0) {
  return `${fmt(amount, decimals)} ${unitName(unitId, amount)}`
}

function trees(count: number) {
  return translate('reports.year.trees', { count: Math.round(count), shown: fmt(count) })
}

/* ---------- totals ---------- */
/** Weighed olives, plus an estimate for the units not yet taken to the mill. */
const olives = computed(() =>
  oliveEstimate({
    season: season.value,
    entries: farm.value.entries,
    extractions: farm.value.extractions,
    units: farm.value.units,
    harvestTypeIds: harvestTypeIds.value,
    seasonStartMonth: startMonth.value,
  }),
)
const weighInRows = computed(() =>
  olives.value.weighIns.map((weighIn) => {
    const units = Object.entries(weighIn.units).map(([unitId, amount]) =>
      unitAmount(unitId, amount, 1),
    )

    return {
      key: weighIn.extractionId,
      name: `${shortDate(weighIn.date)} · ${kg(weighIn.oliveKg)}`,
      detail: units.length
        ? translate('reports.year.weighInUnits', { units: units.join(' + ') })
        : translate('reports.year.weighInNoUnits'),
      value: weighIn.kgPerUnit ? perUnit(weighIn.kgPerUnit.unitId, weighIn.kgPerUnit.kg) : '–',
    }
  }),
)
const pendingRows = computed(() =>
  olives.value.pending.map((row) => ({
    key: row.unitId,
    name: translate('reports.year.notWeighed', {
      units: unitAmount(row.unitId, row.amount, 1),
    }),
    detail: translate(`reports.year.from.${row.source}`, {
      perUnit: perUnit(row.unitId, row.kgPerUnit),
    }),
    value: `≈ ${kg(row.kg)}`,
  })),
)
const unknownText = computed(() =>
  Object.entries(olives.value.unknown)
    .map(([unitId, amount]) => unitAmount(unitId, amount, 1))
    .join(' + '),
)

/** Oil already made this year, plus what the olives not weighed yet should give. */
const oil = computed(() =>
  oilEstimate({
    season: season.value,
    extractions: farm.value.extractions,
    olives: olives.value,
    seasonStartMonth: startMonth.value,
  }),
)
/** How the expected oil was worked out: from which year's yield. */
const oilRateText = computed(() => {
  const rate = oil.value.rate
  if (!rate) {
    return ''
  }
  const shown = formatYield(
    rate.oliveKg,
    rate.oilKg,
    yieldFormatPref.value,
    formatLocale.value,
  )

  return rate.source === 'thisYear'
    ? translate('reports.year.oilAt.thisYear', { yield: shown })
    : translate('reports.year.oilAt.earlier', {
        yield: shown,
        season: seasonLabel(rate.season),
      })
})

/** "44,2 kg per sack". */
function perUnit(unitId: string, kgPerUnit: number) {
  return translate('reports.year.perUnit', {
    kg: `${fmt(showKg(kgPerUnit), 1)} ${translate('common.kg')}`,
    unit: unitName(unitId, 1),
  })
}

const unitTotals = computed(() =>
  Object.entries(summary.value.units).map(([unitId, amount]) => unitAmount(unitId, amount, 1)),
)
const perHarvestDay = computed(() =>
  Object.entries(summary.value.unitsPerHarvestDay).map(([unitId, amount]) =>
    unitAmount(unitId, amount, 1),
  ),
)
const harvestedShare = computed(() =>
  summary.value.farmTrees > 0
    ? Math.min(summary.value.treesHarvested / summary.value.farmTrees, 1)
    : null,
)
const perDayRows = computed(() =>
  summary.value.treesPerDay.map((row) => {
    const type = farm.value.taskTypes.find((each) => each.id === row.taskTypeId)

    return {
      key: row.taskTypeId,
      icon: type?.icon ?? '',
      name: type ? taskName(translate, type) : '?',
      perDay: translate('reports.year.perDayValue', { trees: trees(row.perDay) }),
      detail: translate('reports.year.daysCount', { count: row.days, trees: fmt(row.trees) }),
    }
  }),
)

/* ---------- chart ---------- */
/** Units used in any harvest, most used first; then oil and trees. */
interface MetricChoice {
  key: string
  label: string
  metric: CumulativeMetric
}
const metricChoices = computed<MetricChoice[]>(() => {
  const used = new Map<string, number>()
  for (const entry of farm.value.entries) {
    if (entry.deletedAt || !harvestTypeIds.value.has(entry.taskTypeId)) {
      continue
    }

    // A linked half sack counts in its sack (core/unitFamilies.ts): one choice, not two.
    for (const quantity of inShownUnits(entry.quantities ?? [], farm.value.units)) {
      used.set(quantity.unitId, (used.get(quantity.unitId) ?? 0) + quantity.amount)
    }
  }
  const units: MetricChoice[] = [...used.entries()]
    .sort(([, left], [, right]) => right - left)
    .map(([unitId]) => ({
      key: `unit:${unitId}`,
      label: unitLabel(unitById(unitId), 2),
      metric: { kind: 'unit', unitId },
    }))

  return [
    ...units,
    {
      key: 'oil',
      label: translate('reports.year.oil'),
      metric: { kind: 'oil' },
    },
    {
      key: 'trees',
      label: translate('reports.year.treesHarvested'),
      metric: { kind: 'trees' },
    },
  ]
})
const metricKey = ref<string>()
const metricChoice = computed(
  () =>
    metricChoices.value.find((choice) => choice.key === metricKey.value) ??
    metricChoices.value[0],
)

const curves = computed(() =>
  cumulativeCurves({
    metric: metricChoice.value.metric,
    entries: farm.value.entries,
    units: farm.value.units,
    extractions: farm.value.extractions,
    harvestTypeIds: harvestTypeIds.value,
    seasonStartMonth: startMonth.value,
  }),
)
/** Earlier years with numbers for the chosen metric, newest first. */
const earlierSeasons = computed(() =>
  [...curves.value.keys()]
    .filter((year) => year < season.value)
    .sort((left, right) => right - left),
)
/** Every earlier year with anything to compare: harvest units, olive oil or trees. */
const comparableSeasons = computed(() => {
  const years = new Set<number>()
  for (const choice of metricChoices.value) {
    const all = cumulativeCurves({
      metric: choice.metric,
      entries: farm.value.entries,
      units: farm.value.units,
      extractions: farm.value.extractions,
      harvestTypeIds: harvestTypeIds.value,
      seasonStartMonth: startMonth.value,
    })

    for (const year of all.keys()) {
      if (year < season.value) {
        years.add(year)
      }
    }
  }

  return [...years].sort((left, right) => right - left)
})
type CompareKey = number | 'average'
const compareChoices = computed<CompareKey[]>(() => [
  ...comparableSeasons.value,
  ...(comparableSeasons.value.length > 1 ? (['average'] as const) : []),
])
const compareKey = ref<CompareKey>()
const compare = computed<CompareKey | undefined>(() =>
  compareKey.value != null && compareChoices.value.includes(compareKey.value)
    ? compareKey.value
    : compareChoices.value[0],
)

const compareCurve = computed<CurvePoint[]>(() => {
  if (compare.value === 'average') {
    return averageCurve(earlierSeasons.value.map((year) => curves.value.get(year)!))
  }

  return compare.value == null ? [] : (curves.value.get(compare.value) ?? [])
})

function valueText(value: number) {
  const metric = metricChoice.value.metric
  if (metric.kind === 'oil') {
    return kg(value)
  }
  if (metric.kind === 'trees') {
    return trees(value)
  }

  // Half sacks are common: keep one decimal (24,5), but not for the averages' long tails.
  return unitAmount(metric.unitId, value, value < 100 ? 1 : 0)
}

function axisText(value: number) {
  return fmt(metricChoice.value.metric.kind === 'oil' ? showKg(value) : value)
}

function shortDate(isoDate: string) {
  return new Intl.DateTimeFormat(dateLocale.value, {
    day: 'numeric',
    month: 'short',
  }).format(parseISODate(isoDate))
}

function compareLabel(key: CompareKey) {
  return key === 'average' ? translate('reports.year.average') : seasonLabel(key)
}

const thisYearCurve = computed(() => curves.value.get(season.value) ?? [])

function pointsOf(curve: CurvePoint[], year: number) {
  const [start] = seasonRange(year, startMonth.value)

  return curve.map((point) => ({
    ...point,
    detail: `${shortDate(addDays(start, point.day))} · ${valueText(point.value)}`,
  }))
}

const series = computed(() => {
  const lines = []
  if (compare.value != null && compareCurve.value.length > 0) {
    lines.push({
      key: `compare-${compare.value}`,
      slot: 1,
      label: compareLabel(compare.value),
      // The average has no dates of its own: show it on this year's dates.
      points: pointsOf(
        compareCurve.value,
        compare.value === 'average' ? season.value : compare.value,
      ),
      dashed: compare.value === 'average',
    })
  }
  if (thisYearCurve.value.length > 0) {
    lines.push({
      key: 'this-year',
      slot: 0,
      label: translate('reports.year.thisYear'),
      points: pointsOf(thisYearCurve.value, season.value),
      // While the harvest goes on, the line runs flat to today ("nothing added since");
      // once every field is finished it ends on its last day, like the earlier years.
      until: harvestDone.value ? undefined : todayDay.value,
    })
  }

  return lines
})
const monthTicks = computed(() => seasonMonthTicks(startMonth.value, dateLocale.value))

/** "Last year", "2023" or "the average": what this year is compared with, in a sentence. */
const compareWhen = computed(() => {
  if (compare.value == null) {
    return ''
  }
  let whenKey = 'year'
  if (compare.value === 'average') {
    whenKey = 'average'
  } else if (compare.value === season.value - 1) {
    whenKey = 'lastYear'
  }

  return translate(`reports.year.when.${whenKey}`, {
    year: compare.value === 'average' ? '' : seasonLabel(compare.value),
  })
})

/** "By this day: this year 86 sacks, last year 64 sacks (+34%). Whole year: 140 sacks." */
const caption = computed(() => {
  if (compare.value == null) {
    return ''
  }
  if (compareCurve.value.length === 0) {
    return translate('reports.year.noCompareData', {
      when: compareWhen.value,
      what: metricChoice.value.label,
    })
  }
  const now = valueOnDay(thisYearCurve.value, todayDay.value)
  const then = valueOnDay(compareCurve.value, todayDay.value)
  const change = percentChange(now, then)
  const total = compareCurve.value.at(-1)!.value

  return [
    translate('reports.year.byNow', {
      now: valueText(now),
      when: compareWhen.value,
      then: valueText(then),
    }),
    change == null || change === 0
      ? ''
      : translate('reports.year.change', { change: `${change > 0 ? '+' : ''}${change}%` }),
    translate('reports.year.wholeYear', { when: compareWhen.value, total: valueText(total) }),
  ]
    .filter(Boolean)
    .join(' ')
})

/** How oil or trees so far compare with the chosen year (or the average) by the same day. */
function changeBy(kind: 'oil' | 'trees') {
  if (compare.value == null) {
    return undefined
  }
  const all = cumulativeCurves({
    metric: { kind },
    entries: farm.value.entries,
    units: farm.value.units,
    extractions: farm.value.extractions,
    harvestTypeIds: harvestTypeIds.value,
    seasonStartMonth: startMonth.value,
  })
  const then =
    compare.value === 'average'
      ? averageCurve(
          [...all.keys()].filter((year) => year < season.value).map((year) => all.get(year)!),
        )
      : (all.get(compare.value) ?? [])
  const change = percentChange(
    valueOnDay(all.get(season.value) ?? [], todayDay.value),
    valueOnDay(then, todayDay.value),
  )

  return change == null || change === 0
    ? undefined
    : {
        text: changeText(Math.abs(change)),
        up: change > 0,
      }
}

/** "12% on last year", "12% on 2023", "12% on the average". */
function changeText(change: number) {
  if (compare.value === 'average') {
    return translate('reports.changeVs.average', { change })
  }
  if (compare.value === season.value - 1) {
    return translate('reports.changeVs.lastYear', { change })
  }

  return translate('reports.changeVs.year', { change, year: seasonLabel(compare.value ?? 0) })
}
const oilChange = computed(() => changeBy('oil'))

/**
 * Harvest days so far against the chosen year (or the average) by the same day: a plain note.
 */
const daysChange = computed(() => {
  if (compare.value == null) {
    return undefined
  }
  const days = harvestDaysByDay({
    entries: farm.value.entries,
    harvestTypeIds: harvestTypeIds.value,
    day: todayDay.value,
    seasonStartMonth: startMonth.value,
  })
  let count: number | undefined
  if (compare.value === 'average') {
    const earlier = [...days.entries()].filter(([year]) => year < season.value)
    count = earlier.length
      ? Math.round(earlier.reduce((sum, [, value]) => sum + value, 0) / earlier.length)
      : undefined
  } else {
    count = days.get(compare.value)
  }
  if (!count) {
    return undefined
  }
  const key: Record<'average' | 'lastYear' | 'year', string> = {
    average: 'reports.yearR.daysThen.average',
    lastYear: 'reports.yearR.daysThen.lastYear',
    year: 'reports.yearR.daysThen.year',
  }
  let which: keyof typeof key = 'year'
  if (compare.value === 'average') {
    which = 'average'
  } else if (compare.value === season.value - 1) {
    which = 'lastYear'
  }

  return {
    text: translate(key[which], { count, year: seasonLabel(Number(compare.value)) }),
  }
})
const treesChange = computed(() => changeBy('trees'))

const oilTile = computed(() =>
  oil.value.expectedKg
    ? {
        value: kg(oil.value.madeKg + oil.value.expectedKg),
        remark: translate('reports.estimate'),
        notes: [translate('reports.yearR.madeSoFar', { kg: kg(oil.value.madeKg) })],
      }
    : {
        value: kg(summary.value.oilKg),
        notes: summary.value.oilKg
          ? [translate('reports.yearR.net', { kg: kg(summary.value.netOilKg) })]
          : [],
      },
)
/** The farm's collecting unit if the year used it, else the unit used most. */
const yearUnit = computed(() => {
  const used = Object.entries(summary.value.units).filter(([, amount]) => amount > 0)
  if (!used.length) {
    return undefined
  }
  const defaultId = farm.value.units.find((unit) => unit.isDefault && !unit.deletedAt)?.id
  const [unitId, amount] =
    used.find(([id]) => id === defaultId) ??
    used.sort(([, left], [, right]) => right - left)[0]

  return { unitId, amount }
})
/** The olives in that unit, e.g. "127 τσουβάλια". */
const defaultUnitLine = computed(() =>
  yearUnit.value ? unitAmount(yearUnit.value.unitId, yearUnit.value.amount, 1) : undefined,
)
/** Under the harvest days: that unit a day, e.g. "5,8 τσουβάλια τη μέρα". */
const unitsADayLine = computed(() => {
  const perDay = yearUnit.value && summary.value.unitsPerHarvestDay[yearUnit.value.unitId]

  return perDay
    ? translate('reports.yearR.unitsADay', {
        amount: unitAmount(yearUnit.value.unitId, perDay, 1),
      })
    : undefined
})
const olivesTile = computed(() =>
  olives.value.estimatedKg
    ? {
        value: kg(olives.value.totalKg),
        remark: translate('reports.estimate'),
        notes: [translate('reports.yearR.weighedSoFar', { kg: kg(olives.value.weighedKg) })],
      }
    : {
        value: kg(olives.value.weighedKg),
        notes: [
          ...(defaultUnitLine.value ? [defaultUnitLine.value] : []),
          translate('reports.yearR.productions', { count: summary.value.productions }),
        ],
      },
)
const treesPerHarvestDay = computed(() =>
  summary.value.harvestDays ? summary.value.treesHarvested / summary.value.harvestDays : 0,
)

function compareChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  compareKey.value = value === 'average' ? 'average' : Number(value)
}
</script>

<template>
  <ReportHeader
    :title="$t('reports.yearHeading', { season: seasonLabel(season) })"
    :question="$t('reports.question.year')"
    :control-label="compareChoices.length ? $t('reports.compareWith') : undefined"
  >
    <select
      v-if="compareChoices.length"
      class="pill-select"
      :value="compare"
      :aria-label="$t('reports.compareWith')"
      @change="compareChange"
    >
      <option v-for="key in compareChoices" :key="key" :value="key">
        {{ key === season - 1 ? $t('reports.year.when.lastYear') : compareLabel(key) }}
      </option>
    </select>
  </ReportHeader>

  <div class="answer-grid">
    <AnswerTile
      :label="$t('reports.year.oil')"
      :value="oilTile.value"
      :remark="oilTile.remark"
      :notes="oilTile.notes"
      :change="oilChange"
    />
    <AnswerTile
      :label="$t('reports.year.olives')"
      :value="olivesTile.value"
      :remark="olivesTile.remark"
      :notes="olivesTile.notes"
    />
    <AnswerTile
      v-if="harvestedShare != null"
      :label="$t('reports.yearR.trees')"
      :value="`${fmt(summary.treesHarvested)} / ${fmt(summary.farmTrees)}`"
      :progress="harvestedShare"
      :notes="[$t('reports.yearR.harvested', { percent: Math.round(harvestedShare * 100) })]"
      :change="treesChange"
    />
    <AnswerTile
      v-else
      :label="$t('reports.yearR.trees')"
      :value="fmt(summary.treesHarvested)"
      :notes="[$t('reports.year.noTreeCounts')]"
      :change="treesChange"
    />
    <AnswerTile
      :label="$t('reports.yearR.harvestDays')"
      :value="fmt(summary.harvestDays)"
      :notes="[
        ...(treesPerHarvestDay
          ? [$t('reports.yearR.treesADay', { trees: trees(treesPerHarvestDay) })]
          : []),
        ...(unitsADayLine ? [unitsADayLine] : []),
      ]"
      :change="daysChange"
    />
  </div>

  <ChartCard :title="$t('reports.year.chartTitle')" :caption="caption">
    <template #choices>
      <div class="chips tight" role="group" :aria-label="$t('reports.year.show')">
        <button
          v-for="choice in metricChoices"
          :key="choice.key"
          type="button"
          class="chip small"
          :class="{ selected: metricChoice.key === choice.key }"
          :aria-pressed="metricChoice.key === choice.key"
          @click="metricKey = choice.key"
        >
          {{ choice.label }}
        </button>
      </div>
    </template>
    <CumulativeChart
      v-if="series.length"
      :series="series"
      :months="monthTicks"
      :today="thisYearCurve.length ? todayDay : undefined"
      :today-label="$t('common.today')"
      :format-value="axisText"
      :title="$t('reports.year.chartTitle')"
    />
    <p v-else class="muted small">{{ $t('reports.year.nothingYet') }}</p>
  </ChartCard>

  <DetailsFold :title="$t('reports.details')">
    <dl class="lines per-day">
      <div>
        <dt>
          {{ $t('reports.year.collected') }}
          <small class="muted per-day-detail">{{
            $t('reports.year.harvestDays', { count: summary.harvestDays })
          }}</small>
        </dt>
        <dd>{{ unitTotals.length ? unitTotals.join(' · ') : '0' }}</dd>
      </div>
      <div v-if="perHarvestDay.length">
        <dt>
          {{ $t('reports.year.perHarvestDay') }}
          <small class="muted per-day-detail">{{
            $t('reports.year.perHarvestDayNote')
          }}</small>
        </dt>
        <dd>{{ perHarvestDay.join(' · ') }}</dd>
      </div>
    </dl>

    <template v-if="weighInRows.length || pendingRows.length || unknownText">
      <h3>{{ $t('reports.year.olivesTitle') }}</h3>
      <dl class="lines per-day">
        <div v-for="row in [...weighInRows, ...pendingRows]" :key="row.key">
          <dt>
            {{ row.name }}
            <small class="muted per-day-detail">{{ row.detail }}</small>
          </dt>
          <dd>{{ row.value }}</dd>
        </div>
      </dl>
      <p v-if="unknownText" class="muted small">
        {{ $t('reports.year.unknownWeight', { units: unknownText }) }}
      </p>
    </template>

    <template v-if="oil.status !== 'allWeighed'">
      <h3>{{ $t('reports.year.oilTitle') }}</h3>
      <dl v-if="oil.status === 'estimate'" class="lines per-day">
        <div>
          <dt>
            {{ $t('reports.year.oilFromWaiting', { olives: kg(olives.estimatedKg) }) }}
            <small class="muted per-day-detail">{{ oilRateText }}</small>
          </dt>
          <dd>≈ {{ kg(oil.expectedKg) }}</dd>
        </div>
        <div>
          <dt>{{ $t('reports.year.oilAfterCharges') }}</dt>
          <dd>≈ {{ kg(oil.expectedNetKg) }}</dd>
        </div>
        <div v-if="oil.madeKg">
          <dt>
            {{ $t('reports.year.oilWholeYear') }}
            <small class="muted per-day-detail">{{
              $t('reports.year.oilMadeAlready', { kg: kg(oil.madeKg) })
            }}</small>
          </dt>
          <dd>≈ {{ kg(oil.madeKg + oil.expectedKg) }}</dd>
        </div>
      </dl>
      <p v-if="oil.status === 'nothingYet'" class="muted small">
        {{ $t('reports.year.oilNothingYet') }}
      </p>
      <p v-else-if="oil.missing.includes('yield')" class="muted small">
        {{ $t('reports.year.oilNeedsYield') }}
      </p>
      <p v-else-if="oil.missing.includes('weight')" class="muted small">
        {{ $t('reports.year.oilNeedsWeight', { units: unknownText }) }}
      </p>
    </template>

    <template v-if="perDayRows.length">
      <h3>{{ $t('reports.year.perDayTitle') }}</h3>
      <dl class="lines per-day">
        <div v-for="row in perDayRows" :key="row.key">
          <dt>
            <TaskIcon :icon="row.icon" :size="18" /> {{ row.name }}
            <small class="muted per-day-detail">{{ row.detail }}</small>
          </dt>
          <dd>{{ row.perDay }}</dd>
        </div>
      </dl>
    </template>
  </DetailsFold>

  <HowItWorks
    :notes="[
      $t('reports.yearR.howOlives'),
      $t('reports.yearR.howOil'),
      $t('reports.yearR.howCompare'),
    ]"
  />
</template>
