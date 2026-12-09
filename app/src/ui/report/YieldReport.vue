<script setup lang="ts">
import { useTranslation } from 'i18next-vue'
import { computed, ref } from 'vue'
import { parseISODate, seasonLabel } from '../../core/dates'
import { formatNumber, formatYield } from '../../core/format'
import { seasonHistory, yieldThroughSeason } from '../../core/reports'
import { dateLocale, formatLocale, showKg } from '../../i18n'
import AppIcon from '../AppIcon.vue'
import { downloadCsv } from '../csv'
import { useFarm } from '../farm'
import { seasonMonthTicks } from '../monthTicks'
import { forwardArrow } from '../rtl'
import YieldChart from '../YieldChart.vue'
import AnswerTile from './AnswerTile.vue'
import ChartCard from './ChartCard.vue'
import DetailsFold from './DetailsFold.vue'
import HowItWorks from './HowItWorks.vue'
import ReportHeader from './ReportHeader.vue'

/** When the olives give the most oil: each production's yield by date, up to three years. */
const { t: translate } = useTranslation()
const farm = useFarm()
const startMonth = computed(() => farm.value.settings.seasonStartMonth)

function fmt(value: number, decimals = 1) {
  return formatNumber(value, formatLocale.value, decimals)
}

function yieldText(olives: number, oil: number) {
  return formatYield(olives, oil, farm.value.settings.yieldFormat, formatLocale.value)
}

/** Yield chart values (oil ÷ olives) in the farm's chosen style: 1/4,3 or 23%. */
function yieldAxis(value: number) {
  return value > 0 ? yieldText(1, value) : '–'
}

function shortDate(isoDate: string) {
  return new Intl.DateTimeFormat(dateLocale.value, {
    day: 'numeric',
    month: 'short',
  }).format(parseISODate(isoDate))
}

const lines = computed(() => yieldThroughSeason(farm.value.extractions, startMonth.value))
const history = computed(() => seasonHistory(farm.value.extractions, startMonth.value))
const chosenSeason = ref<number>()
const season = computed(() =>
  chosenSeason.value != null && lines.value.some((line) => line.season === chosenSeason.value)
    ? chosenSeason.value
    : lines.value[0]?.season,
)
const line = computed(() => lines.value.find((each) => each.season === season.value))
/** The picker shows the year in view even before one is picked. */
const seasonModel = computed({
  get: () => season.value,
  set: (value: number | undefined) => (chosenSeason.value = value),
})

function totalsOf(year: number | undefined) {
  return history.value.find((row) => row.season === year)
}

const totals = computed(() => totalsOf(season.value))
/** Against the year before, when it had productions. */
const change = computed(() => {
  const before = totalsOf((season.value ?? 0) - 1)
  if (!before?.oliveKg || !totals.value?.oliveKg) {
    return undefined
  }
  const now = totals.value.oilKg / totals.value.oliveKg
  const then = before.oilKg / before.oliveKg
  if (now === then) {
    return undefined
  }
  const when = translate('reports.year.when.year', { year: seasonLabel(before.season) })

  return {
    text: translate(now > then ? 'reports.yieldR.better' : 'reports.yieldR.worse', {
      when,
      value: yieldText(before.oliveKg, before.oilKg),
    }),
    up: now > then,
  }
})
const bestPoint = computed(() =>
  line.value?.points.reduce<(typeof line.value.points)[number] | undefined>(
    (top, point) => (!top || point.yield > top.yield ? point : top),
    undefined,
  ),
)

/* ---------- chart: up to three years ---------- */
/** More than three cannot be told apart reliably by colour. */
const MAX_YEARS = 3
/** Shown years and their colour slot; a year keeps its colour while it stays on the chart. */
const slots = ref<Map<number, number> | null>(null)
const shownSlots = computed(() => {
  if (slots.value) {
    return slots.value
  }
  const latest = lines.value.slice(0, MAX_YEARS).map((each) => each.season)

  return new Map(latest.map((year, i) => [year, i]))
})

function toggleYear(year: number) {
  const next = new Map(shownSlots.value)
  if (next.has(year)) {
    if (next.size > 1) {
      next.delete(year)
    }
  } else if (next.size < MAX_YEARS) {
    const used = new Set(next.values())
    next.set(year, [0, 1, 2].find((slot) => !used.has(slot)) ?? 0)
  }
  slots.value = next
}

const series = computed(() =>
  lines.value
    .filter((each) => shownSlots.value.has(each.season))
    .map((each) => ({
      key: each.season,
      slot: shownSlots.value.get(each.season) ?? 0,
      label: seasonLabel(each.season),
      points: each.points.map((point) => ({
        day: point.day,
        value: point.yield,
        detail: [
          shortDate(point.date),
          yieldText(point.oliveKg, point.oilKg),
          `${fmt(showKg(point.oliveKg), 0)} ${forwardArrow()} ${fmt(showKg(point.oilKg), 0)} ${translate('common.kg')}`,
          point.acidity == null ? '' : `${translate('oil.acidity')} ${fmt(point.acidity, 2)}%`,
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    })),
)
const monthTicks = computed(() => seasonMonthTicks(startMonth.value, dateLocale.value))

function exportCsv() {
  downloadCsv(
    'yield',
    [
      translate('oil.season'),
      translate('common.date'),
      translate('reports.olivesKg'),
      translate('reports.oilKg'),
      translate('oil.yield'),
      translate('oil.acidity'),
    ],
    lines.value.flatMap((each) =>
      each.points.map((point) => [
        seasonLabel(each.season),
        point.date,
        showKg(point.oliveKg),
        showKg(point.oilKg),
        yieldText(point.oliveKg, point.oilKg),
        point.acidity,
      ]),
    ),
  )
}
</script>

<template>
  <ReportHeader :title="$t('reports.tab.yield')" :question="$t('reports.question.yield')">
    <select
      v-if="lines.length > 1"
      v-model.number="seasonModel"
      class="pill-select"
      :aria-label="$t('oil.season')"
    >
      <option v-for="each in lines" :key="each.season" :value="each.season">
        {{ seasonLabel(each.season) }}
      </option>
    </select>
  </ReportHeader>

  <div class="answer-grid">
    <AnswerTile
      v-if="totals?.oliveKg"
      :label="$t('reports.yieldR.average')"
      :value="yieldText(totals.oliveKg, totals.oilKg)"
      :notes="[$t('reports.yieldR.productions', { count: line?.points.length ?? 0 })]"
      :change="change"
    />
    <AnswerTile
      v-if="bestPoint"
      :label="$t('reports.yieldR.best')"
      :value="yieldText(bestPoint.oliveKg, bestPoint.oilKg)"
      :notes="[
        [
          shortDate(bestPoint.date),
          bestPoint.acidity == null
            ? ''
            : $t('reports.yieldR.acidity', { value: fmt(bestPoint.acidity, 2) }),
        ]
          .filter(Boolean)
          .join(' · '),
      ]"
    />
  </div>

  <ChartCard :title="$t('reports.title.yield')" :caption="$t('reports.yieldNote')">
    <template v-if="lines.length > 1" #choices>
      <div class="chips tight" role="group" :aria-label="$t('reports.yieldR.upToThree')">
        <button
          v-for="each in lines"
          :key="each.season"
          type="button"
          class="chip small"
          :class="{ selected: shownSlots.has(each.season) }"
          :aria-pressed="shownSlots.has(each.season)"
          :disabled="!shownSlots.has(each.season) && shownSlots.size >= MAX_YEARS"
          @click="toggleYear(each.season)"
        >
          {{ seasonLabel(each.season) }}
        </button>
      </div>
      <small class="muted">{{ $t('reports.yieldR.upToThree') }}</small>
    </template>
    <YieldChart
      :series="series"
      :months="monthTicks"
      :format-value="yieldAxis"
      :ratio-axis="farm.settings.yieldFormat === 'ratio'"
      :title="$t('reports.title.yield')"
    />
  </ChartCard>

  <DetailsFold :title="$t('reports.yieldR.detailsEach')">
    <dl class="lines">
      <div
        v-for="point in [...(line?.points ?? [])].reverse()"
        :key="point.date + point.oilKg"
      >
        <dt>
          {{ shortDate(point.date) }}
          <small class="muted per-day-detail"
            >{{ fmt(showKg(point.oliveKg), 0) }} {{ forwardArrow() }}
            {{ fmt(showKg(point.oilKg), 0) }} {{ $t('common.kg')
            }}<template v-if="point.acidity != null">
              · {{ $t('reports.yieldR.acidity', { value: fmt(point.acidity, 2) }) }}</template
            ></small
          >
        </dt>
        <dd>{{ yieldText(point.oliveKg, point.oilKg) }}</dd>
      </div>
    </dl>
    <button type="button" class="btn ghost small" @click="exportCsv">
      <AppIcon name="download" :size="18" /> {{ $t('reports.csv') }}
    </button>
  </DetailsFold>

  <HowItWorks :notes="[$t('reports.yieldR.howYield'), $t('reports.yieldNote')]" />
</template>
