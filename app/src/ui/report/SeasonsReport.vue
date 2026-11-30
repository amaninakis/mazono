<script setup lang="ts">
import { useTranslation } from 'i18next-vue'
import { computed, ref } from 'vue'
import { seasonLabel, seasonOf, todayISO } from '../../core/dates'
import { formatNumber, formatYield } from '../../core/format'
import { seasonHistory } from '../../core/reports'
import { percentChange, seasonStats } from '../../core/reportViews'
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

/** How each year went: the best one, the average, and a bar per year. */
type SeasonMetric = 'oil' | 'net' | 'olives' | 'yield'

const { t: translate } = useTranslation()
const farm = useFarm()
const startMonth = computed(() => farm.value.settings.seasonStartMonth)
const METRICS: SeasonMetric[] = ['oil', 'net', 'olives', 'yield']
const metric = ref<SeasonMetric>('oil')
const current = computed(() => seasonOf(todayISO(), startMonth.value))

function fmt(value: number, decimals = 0) {
  return formatNumber(value, formatLocale.value, decimals)
}

function yieldText(olives: number, oil: number) {
  return formatYield(olives, oil, farm.value.settings.yieldFormat, formatLocale.value)
}

const history = computed(() => seasonHistory(farm.value.extractions, startMonth.value))
const newestFirst = computed(() => [...history.value].reverse())

function valueOf(row: (typeof history.value)[number]) {
  const values: Record<SeasonMetric, number> = {
    oil: row.oilKg,
    net: row.netKg,
    olives: row.oliveKg,
    yield: row.oliveKg ? row.oilKg / row.oliveKg : 0,
  }

  return values[metric.value]
}

/** "2.410 κιλά", or a yield "1/5,2". */
function shown(value: number) {
  return metric.value === 'yield'
    ? yieldText(1, value)
    : `${fmt(value)} ${translate('common.kg')}`
}

const rows = computed(() =>
  history.value.map((row) => ({ season: row.season, value: valueOf(row) })),
)
const stats = computed(() => seasonStats(rows.value, current.value))
const what = computed(() => translate(`reports.seasonWhat.${metric.value}`))
const shownRows = computed(() => history.value.slice(-6))
const bars = computed(() =>
  shownRows.value.map((row) => ({
    label: seasonLabel(row.season),
    value: valueOf(row),
    valueText:
      metric.value === 'yield' ? yieldText(row.oliveKg, row.oilKg) : fmt(valueOf(row)),
  })),
)
const highlight = computed(() => {
  const index = shownRows.value.findIndex((row) => row.season === current.value)
  return index === -1 ? undefined : index
})

const caption = computed(() => {
  const now = rows.value.find((row) => row.season === current.value)
  if (!now || stats.value.average == null) {
    return ''
  }
  const change = percentChange(now.value, stats.value.average) ?? 0
  let side = 'same'
  if (change > 0) {
    side = 'above'
  } else if (change < 0) {
    side = 'below'
  }

  return translate('reports.seasonsR.caption', {
    value: shown(now.value),
    what: what.value,
    change: translate(`reports.seasonsR.${side}`, { percent: Math.abs(change) }),
  })
})

function exportCsv() {
  downloadCsv(
    'seasons',
    [
      translate('oil.season'),
      translate('oil.extractions'),
      translate('reports.olivesKg'),
      translate('reports.oilKg'),
      translate('reports.chargesKg'),
      translate('reports.netKg'),
      translate('oil.yield'),
    ],
    history.value.map((row) => [
      seasonLabel(row.season),
      row.extractions,
      row.oliveKg,
      row.oilKg,
      row.chargesKg,
      row.netKg,
      yieldText(row.oliveKg, row.oilKg),
    ]),
  )
}
</script>

<template>
  <ReportHeader
    :title="$t('reports.tab.seasons')"
    :question="$t('reports.question.seasons')"
  />

  <div class="answer-grid">
    <AnswerTile
      v-if="stats.best"
      :label="$t('reports.seasonsR.best')"
      :value="seasonLabel(stats.best.season)"
      :notes="[shown(stats.best.value), what]"
    />
    <AnswerTile
      v-if="stats.average != null"
      :label="$t('reports.seasonsR.average')"
      :value="shown(stats.average)"
      :notes="[what, $t('reports.seasonsR.earlier')]"
    />
  </div>

  <ChartCard :title="$t('reports.seasonsR.chartTitle')" :caption="caption">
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
          {{ $t(`reports.seasonPill.${each}`) }}
        </button>
      </div>
    </template>
    <SeasonBars
      :bars="bars"
      :title="$t(`reports.seasonPill.${metric}`)"
      :unit="metric === 'yield' ? undefined : $t('reports.inKg')"
      :highlight="highlight"
      :average="stats.average"
    />
    <p class="chart-legend">
      <span v-if="highlight != null"
        ><span class="legend-swatch" aria-hidden="true"></span>
        {{ $t('reports.seasonsR.legendThis') }}</span
      >
      <span v-if="stats.average != null"
        ><span class="legend-dash" aria-hidden="true"></span>
        {{ $t('reports.seasonsR.legendAverage') }}</span
      >
    </p>
  </ChartCard>

  <DetailsFold :title="$t('reports.seasonsR.detailsAll')">
    <div class="table-scroll">
      <table class="report-table">
        <thead>
          <tr>
            <th scope="col">{{ $t('oil.season') }}</th>
            <th scope="col">{{ $t('reports.col.olives') }}</th>
            <th scope="col">{{ $t('reports.seasonsR.made') }}</th>
            <th scope="col">{{ $t('reports.seasonsR.received') }}</th>
            <th scope="col">{{ $t('reports.col.yield') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in newestFirst" :key="row.season">
            <th scope="row">{{ seasonLabel(row.season) }}</th>
            <td>{{ fmt(row.oliveKg) }}</td>
            <td>{{ fmt(row.oilKg) }}</td>
            <td>{{ fmt(row.netKg) }}</td>
            <td>{{ yieldText(row.oliveKg, row.oilKg) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="muted small">{{ $t('reports.kgNote') }}</p>
    <button type="button" class="btn ghost small" @click="exportCsv">
      <AppIcon name="download" :size="18" /> {{ $t('reports.csv') }}
    </button>
  </DetailsFold>

  <HowItWorks :notes="[$t('reports.seasonsR.howNet'), $t('reports.seasonsR.howAverage')]" />
</template>
