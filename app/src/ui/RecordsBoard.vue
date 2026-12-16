<script setup lang="ts">
import type { Comparison, Slot } from '../core/comparisons'
import { useTranslation } from 'i18next-vue'
import { computed, reactive } from 'vue'
import {
  comparisons,
  daySeed,
  latestYearTotals,
  METRES_BETWEEN_TREES,
  perTreeTotals,
} from '../core/comparisons'
import { parseISODate, seasonLabel, seasonOf, todayISO } from '../core/dates'
import { formatMoney, formatNumber, formatYield } from '../core/format'
import { farmRecords } from '../core/records'
import { seasonHistory } from '../core/reports'
import {
  closeToRecords,
  harvestGoing,
  recordsOfSeason,
  seasonWrapUp,
} from '../core/reportViews'
import { unitLabel } from '../core/units'
import { oliveEstimate } from '../core/yearReport'
import {
  currencyPref,
  dateLocale,
  formatLocale,
  showKg,
  showPerKg,
  yieldFormatPref,
} from '../i18n'
import { canDo, useFarm } from './farm'
import AnswerTile from './report/AnswerTile.vue'
import DetailsFold from './report/DetailsFold.vue'
import HowItWorks from './report/HowItWorks.vue'
import ReportHeader from './report/ReportHeader.vue'

/**
 * All-time records, made a little festive: the records broken this year, four record cards,
 * the season records still within reach, the totals put another way, and every record under
 * Details.
 */
const { t: translate, i18next } = useTranslation()
const farm = useFarm()

const result = computed(() =>
  farmRecords({
    fields: farm.value.fields,
    entries: farm.value.entries,
    extractions: farm.value.extractions,
    transactions: farm.value.transactions,
    units: farm.value.units,
    harvestTypeIds: new Set(
      farm.value.taskTypes.filter((x) => x.inputKind === 'harvest').map((x) => x.id),
    ),
    seasonStartMonth: farm.value.settings.seasonStartMonth,
  }),
)
const records = computed(() => result.value.records)
const totals = computed(() => result.value.totals)
const startMonth = computed(() => farm.value.settings.seasonStartMonth)
const thisSeason = computed(() => seasonOf(todayISO(), startMonth.value))
/** Records set this season, by key. */
const newKeys = computed(
  () => new Set<string>(recordsOfSeason(records.value, thisSeason.value, startMonth.value)),
)

function fmt(value: number, decimals = 0) {
  return formatNumber(value, formatLocale.value, decimals)
}

/** Kilos (saved) in the unit shown, with the unit: "1.228 kg" or "2.707 lb". */
function kg(value: number, decimals = 0) {
  return `${fmt(showKg(value), decimals)} ${translate('common.kg')}`
}

function day(isoDate: string) {
  return new Intl.DateTimeFormat(dateLocale.value, { dateStyle: 'medium' }).format(
    parseISODate(isoDate),
  )
}

function yieldText(olives: number, oil: number) {
  return formatYield(olives, oil, yieldFormatPref.value, formatLocale.value)
}

function fieldName(id: string) {
  return farm.value.fields.find((field) => field.id === id)?.name ?? '?'
}

function unitsText(units: Record<string, number>) {
  return Object.entries(units)
    .map(([unitId, amount]) => {
      const unit = farm.value.units.find((x) => x.id === unitId)
      return `${fmt(amount, 1)} ${unitLabel(unit, amount)}`
    })
    .join(' · ')
}

interface Card {
  key: string
  icon: string
  value: string
  detail: string
}

/** One card per record the farm already has. */
const cards = computed<Card[]>(() => {
  const best = records.value
  const list: (Card | false | undefined)[] = [
    best.bestYear && {
      key: 'bestYear',
      icon: '🏆',
      value: kg(best.bestYear.oilKg),
      detail: seasonLabel(best.bestYear.year),
    },
    best.bestYieldYear && {
      key: 'bestYieldYear',
      icon: '📈',
      value: yieldText(best.bestYieldYear.oliveKg, best.bestYieldYear.oilKg),
      detail: seasonLabel(best.bestYieldYear.year),
    },
    best.bestFieldYear && {
      key: 'bestFieldYear',
      icon: '🌳',
      value: kg(best.bestFieldYear.kgPerTree, 1),
      detail: `${fieldName(best.bestFieldYear.fieldId)} · ${seasonLabel(best.bestFieldYear.year)}`,
    },
    best.topField && {
      key: 'topField',
      icon: '🥇',
      value: fieldName(best.topField.fieldId),
      detail: kg(best.topField.oilKg),
    },
    best.bestProduction && {
      key: 'bestProduction',
      icon: '⭐',
      value: yieldText(best.bestProduction.oliveKg, best.bestProduction.oilKg),
      detail: day(best.bestProduction.date),
    },
    best.biggestProduction && {
      key: 'biggestProduction',
      icon: '🛢️',
      value: kg(best.biggestProduction.oilKg),
      detail: day(best.biggestProduction.date),
    },
    best.biggestDay && {
      key: 'biggestDay',
      icon: '🧺',
      value: unitsText(best.biggestDay.units),
      detail: day(best.biggestDay.date),
    },
    best.mostTreesDay && {
      key: 'mostTreesDay',
      icon: '💪',
      value: fmt(best.mostTreesDay.trees),
      detail: day(best.mostTreesDay.date),
    },
    best.lowestAcidity && {
      key: 'lowestAcidity',
      icon: '💎',
      value: `${fmt(best.lowestAcidity.acidity, 2)}%`,
      detail: day(best.lowestAcidity.date),
    },
    canDo(farm.value, 'money') &&
      best.bestPrice && {
        key: 'bestPrice',
        icon: '💶',
        value: translate('reports.perKg', {
          price: formatMoney(
            showPerKg(best.bestPrice.pricePerKg),
            formatLocale.value,
            currencyPref.value,
          ),
        }),
        detail: `${best.bestPrice.party} · ${day(best.bestPrice.date)}`,
      },
  ]

  return list.filter((card): card is Card => !!card)
})

/** The four cards up front: the year, the field, the best batch and the purest oil first. */
const HERO_ORDER = [
  'bestYear',
  'bestFieldYear',
  'bestProduction',
  'lowestAcidity',
  'bestYieldYear',
  'biggestProduction',
  'topField',
  'mostTreesDay',
  'biggestDay',
  'bestPrice',
]
const heroCards = computed(() =>
  HERO_ORDER.map((key) => cards.value.find((card) => card.key === key))
    .filter((card): card is Card => !!card)
    .slice(0, 4),
)
const brokenNames = computed(() =>
  cards.value
    .filter((card) => newKeys.value.has(card.key))
    .map((card) => translate(`records.card.${card.key}`)),
)
const history = computed(() => seasonHistory(farm.value.extractions, startMonth.value))
/** Records "within reach" only while this year's harvest is still going on. */
const harvesting = computed(() => {
  const harvestTypes = new Set(
    farm.value.taskTypes.filter((x) => x.inputKind === 'harvest').map((x) => x.id),
  )

  return harvestGoing({
    entries: farm.value.entries,
    harvestTypeIds: harvestTypes,
    waitingKg: oliveEstimate({
      season: thisSeason.value,
      entries: farm.value.entries,
      extractions: farm.value.extractions,
      units: farm.value.units,
      harvestTypeIds: harvestTypes,
      seasonStartMonth: startMonth.value,
    }).estimatedKg,
    today: todayISO(),
  })
})
const close = computed(() =>
  harvesting.value
    ? closeToRecords(history.value, thisSeason.value).map((row) => ({
        ...row,
        line: translate('records.close.line', {
          now: kg(row.now),
          record: kg(row.record),
          season: seasonLabel(row.recordSeason),
          missing: kg(row.record - row.now),
        }),
      }))
    : [],
)
/** After the harvest: a word on how the year went instead of records within reach. */
const wrapUp = computed(() => {
  if (harvesting.value) {
    return undefined
  }
  const season = seasonWrapUp(history.value, thisSeason.value)
  if (!season) {
    return undefined
  }
  if (season.best && season.share != null && season.share < 1) {
    return {
      best: false,
      title: translate('records.wrap.title'),
      text: translate('records.wrap.text', {
        kg: kg(season.oilKg),
        percent: Math.round(season.share * 100),
        season: seasonLabel(season.best.season),
      }),
    }
  }

  return season.best
    ? {
        best: true,
        title: translate('records.wrap.bestTitle'),
        text: translate('records.wrap.bestText', { kg: kg(season.oilKg) }),
      }
    : {
        best: false,
        title: translate('records.wrap.title'),
        text: translate('records.wrap.firstText', { kg: kg(season.oilKg) }),
      }
})

const totalLines = computed(() =>
  [
    { key: 'netOil', value: kg(totals.value.netOilKg) },
    { key: 'olives', value: kg(totals.value.oliveKg) },
    { key: 'productions', value: fmt(totals.value.productions) },
    { key: 'harvestDays', value: fmt(totals.value.harvestDays) },
    { key: 'trees', value: fmt(totals.value.treesHarvested) },
    {
      key: 'sales',
      value: formatMoney(totals.value.salesAmount, formatLocale.value, currencyPref.value),
    },
  ].filter((line) => line.key !== 'sales' || canDo(farm.value, 'money')),
)

/* ---------- put another way ---------- */
const harvestTypeIds = computed(
  () =>
    new Set(farm.value.taskTypes.filter((x) => x.inputKind === 'harvest').map((x) => x.id)),
)
const latestYear = computed(() =>
  latestYearTotals(
    farm.value.extractions,
    farm.value.entries,
    harvestTypeIds.value,
    farm.value.settings.seasonStartMonth,
  ),
)
/** "Show another" taps per place on screen. */
const turns = reactive<Partial<Record<Slot, number>>>({})
const seed = daySeed(new Date())
const compareCards = computed(() => {
  const best = records.value

  return comparisons(
    {
      latest: latestYear.value,
      all: {
        oliveKg: totals.value.oliveKg,
        netOilKg: totals.value.netOilKg,
        trees: totals.value.treesHarvested,
      },
      bestYear: best.bestYear && {
        season: best.bestYear.year,
        netOilKg: best.bestYear.netKg,
      },
      biggestProduction: best.biggestProduction,
      busiestDay: best.mostTreesDay,
      perTree: perTreeTotals(
        farm.value.extractions,
        farm.value.entries,
        harvestTypeIds.value,
        farm.value.settings.seasonStartMonth,
      ),
      farmTrees: farm.value.fields
        .filter((field) => !field.archived)
        .reduce((sum, field) => sum + (field.trees || 0), 0),
    },
    seed,
    turns,
  )
})

const FRACTION_KEYS: Record<string, string> = {
  '¼': 'quarter',
  '⅓': 'third',
  '½': 'half',
  '⅔': 'twoThirds',
  '¾': 'threeQuarters',
}

function when(card: Comparison) {
  if (card.scope === 'year') {
    const thisYear = seasonOf(todayISO(), farm.value.settings.seasonStartMonth)

    return card.season === thisYear
      ? translate('compare.when.thisYear')
      : translate('compare.when.year', { year: seasonLabel(card.season ?? 0) })
  }

  return translate(`compare.when.${card.scope}`, {
    year: seasonLabel(card.season ?? 0),
    date: card.date ? day(card.date) : '',
  })
}

/**
 * "a bathtub" / "3 bathtubs". `after` is for "… for 3 donkeys": Greek then needs the
 * accusative (για 3 γαϊδάρους), kept as oneTo / manyTo where it differs.
 */
function objectName(reference: string, count: number, after = false) {
  const form = count === 1 ? 'one' : 'many'
  const key = `compare.ref.${reference}.${form}`
  const toKey = `${key}To`
  const chosen = after && i18next.exists(toKey) ? toKey : key

  return translate(chosen, { count: fmt(count, count % 1 ? 1 : 0) })
}

function thing(card: Comparison) {
  const amount = card.amount
  if (!card.reference || !amount) {
    return ''
  }
  if (amount.kind === 'times') {
    return objectName(card.reference, amount.count)
  }
  if (amount.kind === 'about') {
    return translate('compare.about', {
      thing: translate(`compare.ref.${card.reference}.one`),
    })
  }

  return translate(`compare.fraction.${FRACTION_KEYS[amount.part]}`, {
    of: translate(`compare.ref.${card.reference}.of`),
  })
}

/** Sentences that read differently for all years or for the farm's trees. */
const SENTENCE_KEYS: Partial<Record<string, string>> = {
  'oilPerTree:all': 'oilPerTreeAll',
  'olivesPerLitre:all': 'olivesPerLitreAll',
  'treeLine:farm': 'treeLineFarm',
}

function sentence(card: Comparison) {
  // Kilos of olives per litre read in pounds where the grove weighs in pounds.
  const count = card.measure === 'olivesPerLitre' ? showKg(card.count ?? 0) : (card.count ?? 0)
  if (card.measure === 'family' && count < 1) {
    return translate('compare.say.familyMonths', {
      when: when(card),
      count: Math.max(Math.round(count * 12), 1),
    })
  }

  return translate(`compare.say.${SENTENCE_KEYS[card.id] ?? card.measure}`, {
    when: when(card),
    thing: thing(card),
    count: fmt(count, count % 1 ? 1 : 0),
    trees: fmt(card.trees ?? 0),
  })
}

/** Comparisons whose "more to go" is a weight. */
const WEIGHTS = new Set(['oilWeight', 'oliveWeight'])

/** "18 litres more for 7 bathtubs." */
function nextLine(card: Comparison) {
  if (!card.next || !card.reference) {
    return ''
  }
  const missing =
    card.measure === 'treeLine'
      ? Math.ceil(card.next.missing / METRES_BETWEEN_TREES)
      : Math.ceil(WEIGHTS.has(card.measure) ? showKg(card.next.missing) : card.next.missing)

  return translate(`compare.next.${card.measure}`, {
    missing: fmt(missing),
    thing: objectName(card.reference, card.next.count, true),
  })
}

function showAnother(card: Comparison) {
  turns[card.slot] = (turns[card.slot] ?? 0) + 1
}
</script>

<template>
  <ReportHeader
    :title="$t('reports.tab.records')"
    :question="$t('reports.question.records')"
  />

  <section v-if="brokenNames.length" class="card records-banner">
    <span class="records-trophy" aria-hidden="true">🏆</span>
    <div>
      <strong>{{ $t('records.broke', { count: brokenNames.length }) }}</strong>
      <span>{{ brokenNames.join(' · ') }}</span>
    </div>
  </section>

  <div class="answer-grid">
    <AnswerTile
      v-for="card in heroCards"
      :key="card.key"
      :label="$t(`records.nick.${card.key}`)"
      :value="card.value"
      :what="$t(`records.what.${card.key}`)"
      :notes="[card.detail, $t(`records.quip.${card.key}`)]"
      :badge="newKeys.has(card.key) ? $t('records.newTag') : undefined"
    />
  </div>

  <section v-if="close.length" class="card records-close">
    <h3>{{ $t('records.close.title') }}</h3>
    <div v-for="row in close" :key="row.kind" class="close-record">
      <div class="row-between">
        <span>{{ $t(`records.close.${row.kind}`) }}</span>
        <strong>{{ Math.round(row.share * 100) }}%</strong>
      </div>
      <span
        class="badge-bar"
        role="progressbar"
        :aria-label="$t(`records.close.${row.kind}`)"
        :aria-valuenow="Math.round(row.share * 100)"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <span :style="{ width: `${Math.round(row.share * 100)}%` }"></span>
      </span>
      <small class="muted">{{ row.line }}</small>
    </div>
  </section>
  <section v-else-if="wrapUp" class="card wrap-up">
    <span class="wrap-up-icon" :class="{ best: wrapUp.best }" aria-hidden="true">{{
      wrapUp.best ? '🏆' : '🫒'
    }}</span>
    <div>
      <h3>{{ wrapUp.title }}</h3>
      <p>{{ wrapUp.text }} {{ $t('records.wrap.next') }}</p>
    </div>
  </section>

  <section class="card">
    <h3>{{ $t('records.totalsTitle') }}</h3>
    <dl class="lines">
      <div v-for="line in totalLines" :key="line.key">
        <dt>{{ $t(`records.total.${line.key}`) }}</dt>
        <dd>{{ line.value }}</dd>
      </div>
    </dl>
  </section>

  <section v-if="compareCards.length" class="card">
    <h3>{{ $t('compare.title') }}</h3>
    <ul class="compare-list">
      <li v-for="card in compareCards" :key="card.slot" class="compare-card">
        <span class="compare-icon" aria-hidden="true">{{ card.icon }}</span>
        <div class="compare-body">
          <p class="compare-text">{{ sentence(card) }}</p>
          <template v-if="card.next">
            <span
              class="badge-bar"
              role="progressbar"
              :aria-label="nextLine(card)"
              :aria-valuenow="Math.round(card.next.progress * 100)"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <span :style="{ width: `${Math.round(card.next.progress * 100)}%` }"></span>
            </span>
            <small class="muted">{{ nextLine(card) }}</small>
          </template>
          <button
            v-if="card.more"
            type="button"
            class="btn ghost small compare-another"
            @click="showAnother(card)"
          >
            {{ $t('compare.another') }}
          </button>
        </div>
      </li>
    </ul>
  </section>

  <DetailsFold :title="$t('records.allRecords', { count: cards.length })">
    <ul class="record-grid">
      <li v-for="card in cards" :key="card.key" class="record-card">
        <span class="record-icon" aria-hidden="true">{{ card.icon }}</span>
        <span class="record-name">{{ $t(`records.card.${card.key}`) }}</span>
        <strong class="record-value">{{ card.value }}</strong>
        <span class="record-detail">{{ card.detail }}</span>
        <span v-if="newKeys.has(card.key)" class="record-new">{{
          $t('records.newThisYear')
        }}</span>
      </li>
    </ul>
  </DetailsFold>

  <HowItWorks :notes="[$t('records.howNew'), $t('compare.note')]" />
</template>
