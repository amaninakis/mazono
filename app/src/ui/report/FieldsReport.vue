<script setup lang="ts">
import type { FieldSeasonCell } from '../../core/reports'
import type { FieldMetric, OliveMeasure } from '../../core/reportViews'
import { useTranslation } from 'i18next-vue'
import { computed, ref } from 'vue'
import { seasonLabel } from '../../core/dates'
import { formatNumber, formatYield } from '../../core/format'
import { fieldSeasonReport, yieldShare } from '../../core/reports'
import {
  allFieldsValue,
  fieldMetricValue,
  fieldRanking,
  percentChange,
} from '../../core/reportViews'
import { unitLabel, unitPlural } from '../../core/units'
import { formatLocale, showKg } from '../../i18n'
import AppIcon from '../AppIcon.vue'
import { usePrefersDark } from '../colorScheme'
import { downloadCsv } from '../csv'
import { useFarm } from '../farm'
import AnswerTile from './AnswerTile.vue'
import ChartCard from './ChartCard.vue'
import DetailsFold from './DetailsFold.vue'
import HowItWorks from './HowItWorks.vue'
import ReportHeader from './ReportHeader.vue'

/**
 * How each field did in a season: the fields ranked as bars by the chosen measure, each
 * against its own average of the earlier seasons; every season's numbers are under Details.
 */
const { t: translate } = useTranslation()
const farm = useFarm()
const prefersDark = usePrefersDark()
const startMonth = computed(() => farm.value.settings.seasonStartMonth)

const METRICS: FieldMetric[] = ['oilPerTree', 'oil', 'olivesPerTree', 'olives', 'yield']
const metric = ref<FieldMetric>('oilPerTree')
const measure = ref<OliveMeasure>('units')
const isOlives = computed(() => metric.value === 'olives' || metric.value === 'olivesPerTree')
/** Kilos for olives only when asked; oil and yield do not use units. */
const shownMeasure = computed<OliveMeasure>(() => (isOlives.value ? measure.value : 'units'))

function fmt(value: number, decimals = 1) {
  return formatNumber(value, formatLocale.value, decimals)
}

function unitById(id: string) {
  return farm.value.units.find((unit) => unit.id === id)
}

const report = computed(() =>
  fieldSeasonReport(
    farm.value.fields,
    farm.value.entries,
    farm.value.extractions,
    farm.value.units,
    new Set(farm.value.taskTypes.filter((x) => x.inputKind === 'harvest').map((x) => x.id)),
    startMonth.value,
  ),
)
const seasons = computed(() => [...report.value.seasons].reverse())
const chosenSeason = ref<number>()
const season = computed(() =>
  chosenSeason.value != null && seasons.value.includes(chosenSeason.value)
    ? chosenSeason.value
    : seasons.value[0],
)

/** The picker shows the year in view even before one is picked. */
const seasonModel = computed({
  get: () => season.value,
  set: (value: number | undefined) => (chosenSeason.value = value),
})

/** The only collection unit used in harvests, if just one; then olives read "95 sacks". */
const onlyUnit = computed(() => {
  const ids = new Set(
    report.value.rows.flatMap((row) =>
      Object.values(row.cells).flatMap((cell) => Object.keys(cell.units)),
    ),
  )

  return ids.size === 1 ? unitById([...ids][0]) : undefined
})
const unitsName = computed(() =>
  onlyUnit.value ? unitPlural(onlyUnit.value) : translate('reports.units'),
)

function fieldName(id: string) {
  return farm.value.fields.find((field) => field.id === id)?.name ?? '?'
}

/** A number as shown, with its unit: "4,1 κιλά", "95 τσουβάλια", "1/5,2". */
function valueText(value: number | null, cell?: FieldSeasonCell) {
  if (value == null) {
    return '–'
  }

  return withUnit(value, cell)
}

/** The table under Details: the number alone, the measure is in its title. */
function plainText(value: number | null) {
  if (value == null) {
    return '–'
  }
  if (metric.value === 'yield') {
    return formatYield(1, value, farm.value.settings.yieldFormat, formatLocale.value)
  }
  const perTree = metric.value === 'oilPerTree' || metric.value === 'olivesPerTree'

  return fmt(isWeight() ? showKg(value) : value, perTree ? 1 : 0)
}

/** Whether the measure shown is a weight (kilos or pounds), not collection units or yield. */
function isWeight() {
  return metric.value !== 'yield' && (!isOlives.value || shownMeasure.value === 'kg')
}

function withUnit(value: number, cell?: FieldSeasonCell) {
  const kg = translate('common.kg')

  if (metric.value === 'yield') {
    return formatYield(1, value, farm.value.settings.yieldFormat, formatLocale.value)
  }
  if (metric.value === 'oil') {
    return `≈ ${fmt(showKg(value), 0)} ${kg}`
  }
  if (metric.value === 'oilPerTree') {
    return `${fmt(showKg(value), 1)} ${kg}`
  }
  const perTree = metric.value === 'olivesPerTree'
  if (shownMeasure.value === 'kg') {
    return `${fmt(showKg(value), perTree ? 1 : 0)} ${kg}`
  }
  if (onlyUnit.value || !cell) {
    const unit = onlyUnit.value
    const name = unit
      ? unitLabel(unit, value).toLocaleLowerCase(formatLocale.value)
      : translate('reports.units')

    return `${fmt(value, perTree ? 2 : 1)} ${name}`
  }

  // Several units: each one, e.g. "0,8 sacks · 0,1 bins".
  return Object.entries(cell.units)
    .filter(([, amount]) => amount > 0)
    .map(([unitId, amount]) => {
      const shown = perTree ? amount / cell.perTreeOf : amount
      return `${fmt(shown, perTree ? 2 : 1)} ${unitLabel(unitById(unitId), shown)}`
    })
    .join(' · ')
}

const ranks = computed(() =>
  season.value == null
    ? []
    : fieldRanking(report.value, season.value, metric.value, shownMeasure.value),
)
const largest = computed(() => Math.max(...ranks.value.map((rank) => rank.value), 0))
const bars = computed(() =>
  ranks.value.map((rank) => ({
    key: rank.fieldId,
    name: fieldName(rank.fieldId),
    value: valueText(rank.value, rank.cell),
    length: largest.value ? rank.value / largest.value : 0,
    change:
      rank.change == null || rank.change === 0
        ? undefined
        : { text: `${Math.abs(rank.change)}%`, up: rank.change > 0 },
  })),
)

const allValue = computed(() =>
  season.value == null
    ? null
    : allFieldsValue(report.value, season.value, metric.value, shownMeasure.value),
)
/** All fields together against their average of the earlier seasons. */
const allChange = computed(() => {
  const earlier = report.value.seasons
    .filter((year) => season.value != null && year < season.value)
    .map((year) => allFieldsValue(report.value, year, metric.value, shownMeasure.value))
    .filter((value): value is number => value != null)
  if (!earlier.length || allValue.value == null) {
    return undefined
  }
  const change = percentChange(
    allValue.value,
    earlier.reduce((sum, value) => sum + value, 0) / earlier.length,
  )

  return change == null || change === 0
    ? undefined
    : {
        text: translate('reports.fieldsR.vsAverage', { change: Math.abs(change) }),
        up: change > 0,
      }
})
/** "olive oil per tree", "sacks per tree"… */
const what = computed(() => {
  if (isOlives.value && shownMeasure.value === 'units' && onlyUnit.value) {
    const name = unitPlural(onlyUnit.value).toLocaleLowerCase(formatLocale.value)

    return metric.value === 'olivesPerTree'
      ? translate('reports.fieldsR.perTreeUnit', { unit: name })
      : name
  }

  return translate(`reports.what.${metric.value}`)
})

/* ---------- every season, under Details ---------- */
const tableSeasons = computed(() => report.value.seasons.slice(-5))
const tableMax = computed(() =>
  Math.max(
    ...report.value.rows.flatMap((row) =>
      tableSeasons.value.map(
        (year) => fieldMetricValue(row.cells[year], metric.value, shownMeasure.value) ?? 0,
      ),
    ),
    0,
  ),
)
const farmYields = computed(() =>
  report.value.rows.flatMap((row) =>
    report.value.seasons
      .map((year) => fieldMetricValue(row.cells[year], 'yield'))
      .filter((value): value is number => value != null),
  ),
)

/** Stronger shades for better values; yield on a fixed scale of usual yields. */
function cellShade(cell: FieldSeasonCell | undefined) {
  const value = fieldMetricValue(cell, metric.value, shownMeasure.value)
  if (!value) {
    return undefined
  }
  let share: number
  if (metric.value === 'yield') {
    share = yieldShare(value, farmYields.value)
  } else if (tableMax.value) {
    share = value / tableMax.value
  } else {
    return undefined
  }

  return { '--shade': `${Math.round(10 + share * 55)}%` }
}
const shadeLegend = computed(() => {
  const better = prefersDark.value ? 'lighter' : 'darker'

  return metric.value === 'yield'
    ? translate(`reports.shadeLegend.${better}Yield`)
    : translate(`reports.shadeLegend.${better}`)
})
const cellInfo = ref('')

function cellDetail(name: string, year: number, cell: FieldSeasonCell | undefined) {
  if (!cell) {
    return `${name} · ${seasonLabel(year)}: –`
  }
  const units = Object.entries(cell.units)
    .map(([unitId, amount]) => `${fmt(amount)} ${unitLabel(unitById(unitId), amount)}`)
    .join(' · ')
  const details = {
    field: name,
    season: seasonLabel(year),
    oil: fmt(showKg(cell.oilKg), 0),
    units: units || '–',
    trees: cell.perTreeOf,
  }

  return cell.oilKg
    ? translate('reports.fieldCellDetail', details)
    : translate('reports.fieldCellNoOil', details)
}

function perTreeShown(value: number | null) {
  return value == null ? null : showKg(value)
}

function exportCsv() {
  const unitIds = [
    ...new Set(
      report.value.rows.flatMap((row) =>
        Object.values(row.cells).flatMap((cell) => Object.keys(cell.units)),
      ),
    ),
  ]
  downloadCsv(
    'fields',
    [
      translate('reports.field'),
      translate('oil.season'),
      translate('reports.oilKg'),
      translate('reports.netKg'),
      translate('reports.olivesKg'),
      translate('reports.col.yield'),
      translate('reports.treesCounted'),
      translate('reports.oilPerTree'),
      ...unitIds.map((id) => {
        const unit = unitById(id)
        return unit ? unitPlural(unit) : '?'
      }),
    ],
    report.value.rows.flatMap((row) =>
      Object.entries(row.cells).map(([year, cell]) => [
        row.field.name,
        seasonLabel(Number(year)),
        showKg(cell.oilKg),
        showKg(cell.netKg),
        cell.oliveKg ? showKg(cell.oliveKg) : null,
        cell.oliveKg
          ? formatYield(
              cell.oliveKg,
              cell.oilKg,
              farm.value.settings.yieldFormat,
              formatLocale.value,
            )
          : null,
        cell.perTreeOf || null,
        perTreeShown(fieldMetricValue(cell, 'oilPerTree')),
        ...unitIds.map((id) => cell.units[id] ?? null),
      ]),
    ),
  )
}
</script>

<template>
  <ReportHeader :title="$t('reports.tab.fields')" :question="$t('reports.question.fields')">
    <select
      v-if="seasons.length > 1"
      v-model.number="seasonModel"
      class="pill-select"
      :aria-label="$t('oil.season')"
    >
      <option v-for="year in seasons" :key="year" :value="year">
        {{ seasonLabel(year) }}
      </option>
    </select>
  </ReportHeader>

  <p v-if="!bars.length" class="card muted">{{ $t('reports.empty.fields') }}</p>
  <template v-else>
    <div class="answer-grid">
      <AnswerTile
        :label="$t('reports.fieldsR.best')"
        :value="bars[0].name"
        :notes="[bars[0].value, what]"
      />
      <AnswerTile
        :label="$t('reports.fieldsR.all')"
        :value="valueText(allValue)"
        :notes="[what]"
        :change="allChange"
      />
    </div>

    <ChartCard :title="seasonLabel(season ?? 0)">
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
            {{ $t(`reports.pill.${each}`) }}
          </button>
        </div>
        <div
          v-if="isOlives"
          class="segmented small"
          role="group"
          :aria-label="$t('reports.fieldsR.measure')"
        >
          <button
            type="button"
            :class="{ selected: measure === 'units' }"
            :aria-pressed="measure === 'units'"
            @click="measure = 'units'"
          >
            {{ unitsName }}
          </button>
          <button
            type="button"
            :class="{ selected: measure === 'kg' }"
            :aria-pressed="measure === 'kg'"
            @click="measure = 'kg'"
          >
            {{ $t('reports.fieldsR.kg') }}
          </button>
        </div>
      </template>
      <ul class="rank-bars">
        <li v-for="bar in bars" :key="bar.key">
          <span class="rank-name">{{ bar.name }}</span>
          <strong class="rank-value">{{ bar.value }}</strong>
          <span class="rank-track" aria-hidden="true">
            <span :style="{ width: `${bar.length * 100}%` }"></span>
          </span>
          <small v-if="bar.change" class="rank-change" :class="bar.change.up ? 'up' : 'down'">
            {{ bar.change.up ? '▲' : '▼' }} {{ bar.change.text }}
          </small>
        </li>
      </ul>
      <p class="muted small">{{ $t('reports.fieldsR.note') }}</p>
    </ChartCard>

    <DetailsFold :title="$t('reports.fieldsR.allYears', { metric: what })">
      <div class="table-scroll">
        <table class="heat-table">
          <thead>
            <tr>
              <th scope="col">{{ $t('reports.field') }}</th>
              <th v-for="year in tableSeasons" :key="year" scope="col">
                {{ seasonLabel(year) }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in report.rows" :key="row.field.id">
              <th scope="row">{{ row.field.name }}</th>
              <td
                v-for="year in tableSeasons"
                :key="year"
                :class="{ shaded: cellShade(row.cells[year]) }"
                :style="cellShade(row.cells[year])"
                :title="cellDetail(row.field.name, year, row.cells[year])"
                @click="cellInfo = cellDetail(row.field.name, year, row.cells[year])"
              >
                {{ plainText(fieldMetricValue(row.cells[year], metric, shownMeasure)) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="shade-legend">
        <span class="shade-swatch" aria-hidden="true"></span>{{ shadeLegend }}
      </p>
      <p class="chart-tooltip" :class="{ empty: !cellInfo }" role="status">{{ cellInfo }}</p>
      <button type="button" class="btn ghost small" @click="exportCsv">
        <AppIcon name="download" :size="18" /> {{ $t('reports.csv') }}
      </button>
    </DetailsFold>
  </template>

  <HowItWorks :notes="[$t('reports.fieldsNote')]" />
</template>
