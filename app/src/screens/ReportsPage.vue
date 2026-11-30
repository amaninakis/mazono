<script setup lang="ts">
import { useTranslation } from 'i18next-vue'
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { seasonOf, todayISO } from '../core/dates'
import { seasonHistory, yearEconomics, yieldThroughSeason } from '../core/reports'
import { canDo, useFarm } from '../ui/farm'
import RecordsBoard from '../ui/RecordsBoard.vue'
import CostReport from '../ui/report/CostReport.vue'
import FieldsReport from '../ui/report/FieldsReport.vue'
import ReportHeader from '../ui/report/ReportHeader.vue'
import SeasonsReport from '../ui/report/SeasonsReport.vue'
import YieldReport from '../ui/report/YieldReport.vue'
import ScrollRow from '../ui/ScrollRow.vue'
import YearReport from '../ui/YearReport.vue'

/**
 * Reports, one at a time. Each follows the same order: its title and question, the answer in
 * a few large numbers, one chart, then "Details" (closed) and "How these are worked out".
 */
type ReportKey = 'year' | 'fields' | 'seasons' | 'yield' | 'money' | 'records'

const { t: translate } = useTranslation()
const farm = useFarm()
/** An empty report points to where its data comes from. */
const canLogWork = computed(() => canDo(farm.value, 'work', 'change'))
const startMonth = computed(() => farm.value.settings.seasonStartMonth)
const REPORTS: ReportKey[] = ['year', 'fields', 'seasons', 'yield', 'money', 'records']
const report = ref<ReportKey>('year')

/** Anything logged in the current farming year. */
const hasThisYear = computed(() => {
  const current = seasonOf(todayISO(), startMonth.value)
  function inYear(row: { date: string; deletedAt?: number }) {
    return !row.deletedAt && seasonOf(row.date, startMonth.value) === current
  }

  return farm.value.entries.some(inYear) || farm.value.extractions.some(inYear)
})

const hasData = computed(() => {
  const extractions = farm.value.extractions.some((x) => !x.deletedAt)
  const lookup: Record<ReportKey, () => boolean> = {
    year: () => hasThisYear.value,
    fields: () => extractions || farm.value.entries.some((entry) => !entry.deletedAt),
    seasons: () => seasonHistory(farm.value.extractions, startMonth.value).length > 0,
    yield: () => yieldThroughSeason(farm.value.extractions, startMonth.value).length > 0,
    money: () =>
      yearEconomics(farm.value.transactions, farm.value.extractions, startMonth.value).length >
      0,
    records: () => extractions || farm.value.entries.length > 0,
  }

  return lookup[report.value]()
})

/** The cost report needs access to money. */
const visibleReports = computed(() =>
  REPORTS.filter((key) => key !== 'money' || canDo(farm.value, 'money')),
)
</script>

<template>
  <main class="page reports">
    <header class="page-head">
      <h1>{{ $t('nav.reports') }}</h1>
    </header>
    <ScrollRow class="chips report-tabs" role="tablist" :selected-key="report">
      <button
        v-for="key in visibleReports"
        :key="key"
        type="button"
        role="tab"
        class="chip"
        :class="{ selected: report === key }"
        :aria-selected="report === key"
        @click="report = key"
      >
        {{ $t(`reports.tab.${key}`) }}
      </button>
    </ScrollRow>

    <template v-if="!hasData">
      <ReportHeader
        :title="$t(`reports.tab.${report}`)"
        :question="translate(`reports.question.${report}`)"
      />
      <section class="card empty-note">
        <p>{{ $t(`reports.empty.${report}`) }}</p>
        <RouterLink v-if="canLogWork" to="/new" class="btn small">
          {{ $t('reports.logHarvest') }}
        </RouterLink>
      </section>
    </template>
    <YearReport v-else-if="report === 'year'" />
    <FieldsReport v-else-if="report === 'fields'" />
    <SeasonsReport v-else-if="report === 'seasons'" />
    <YieldReport v-else-if="report === 'yield'" />
    <CostReport v-else-if="report === 'money'" />
    <RecordsBoard v-else />
  </main>
</template>
