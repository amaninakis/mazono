<script setup lang="ts">
import type { Shortfall } from '../core/oil'
import type { StockMovement, Transaction } from '../core/types'
import { useTranslation } from 'i18next-vue'
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { byNewest, parseISODate, seasonLabel, seasonOf, todayISO } from '../core/dates'
import { formatNumber, formatYield } from '../core/format'
import {
  chargeShare,
  chargesKg,
  isUntrackedSale,
  netOil,
  newShortfalls,
  oilByEntry,
  seasonTotals,
  shortfalls,
  stockLevels,
  trackedVintages,
  unitWeights,
} from '../core/oil'
import { dateLocale, formatLocale, showKg, yieldFormatPref } from '../i18n'
import AppIcon from '../ui/AppIcon.vue'
import { canDo, locationName, useFarm } from '../ui/farm'
import OilDrop from '../ui/OilDrop.vue'
import { oilPeriod } from '../ui/periods'
import { forwardArrow } from '../ui/rtl'
import ShortfallModal from '../ui/ShortfallModal.vue'
import { vSlidingMark } from '../ui/slidingMark'
import StockMoveModal from '../ui/StockMoveModal.vue'
import { showToast } from '../ui/toast'
import YearPicker from '../ui/YearPicker.vue'

const { t: translate } = useTranslation()
const farm = useFarm()
const router = useRouter()
const startMonth = computed(() => farm.value.settings.seasonStartMonth)

function fmt(value: number, decimals = 1) {
  return formatNumber(value, formatLocale.value, decimals)
}

/** Kilos (saved) in the unit shown, kilos or pounds. */
function weight(kg: number, decimals = 1) {
  return fmt(showKg(kg), decimals)
}

/** Charges always show two decimals, like the mill's slip: "11,70". */
function chargeKg(value: number) {
  return formatNumber(showKg(value), formatLocale.value, 2, 2)
}

function yieldOf(olives: number, oil: number) {
  return formatYield(olives, oil, yieldFormatPref.value, formatLocale.value)
}

function pct(part: number, whole: number) {
  return `${fmt(chargeShare(part, whole) * 100)}%`
}

function shortDay(isoDate: string) {
  return new Intl.DateTimeFormat(dateLocale.value, {
    day: 'numeric',
    month: 'short',
  }).format(parseISODate(isoDate))
}

function day(isoDate: string) {
  return new Intl.DateTimeFormat(dateLocale.value, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parseISODate(isoDate))
}

/* ---------- season ---------- */
const currentSeason = seasonOf(todayISO(), startMonth.value)
const seasons = computed(() => {
  const set = new Set([
    currentSeason,
    ...farm.value.extractions.map((x) => seasonOf(x.date, startMonth.value)),
  ])

  return [...set].sort((left, right) => right - left)
})
const season = computed({
  get: () => oilPeriod.season ?? currentSeason,
  set: (value: number) => (oilPeriod.season = value),
})

const extractions = computed(() =>
  farm.value.extractions
    .filter((x) => seasonOf(x.date, startMonth.value) === season.value)
    .sort((left, right) => (left.date < right.date ? 1 : -1)),
)
const totals = computed(() =>
  seasonTotals(farm.value.extractions, season.value, startMonth.value),
)
function millName(id?: string) {
  return farm.value.mills.find((mill) => mill.id === id)?.name
}

/** Estimated oil per field this season, from the harvest days linked to each extraction. */
const perField = computed(() => {
  const weights = unitWeights(farm.value.units, farm.value.extractions)
  const entryField = new Map(farm.value.entries.map((entry) => [entry.id, entry.fieldId]))
  const acc: Record<string, { oil: number; net: number }> = {}
  for (const x of extractions.value) {
    for (const [entryId, oil] of Object.entries(oilByEntry(x, weights, farm.value.units))) {
      const fieldId = entryField.get(entryId)
      if (!fieldId) {
        continue
      }
      const fieldOil = (acc[fieldId] ??= { oil: 0, net: 0 })
      fieldOil.oil += oil.oil
      fieldOil.net += oil.net
    }
  }

  return farm.value.fields
    .filter((field) => acc[field.id])
    .map((field) => ({
      field,
      ...acc[field.id],
      perTree: field.trees ? acc[field.id].oil / field.trees : null,
    }))
    .sort((left, right) => right.oil - left.oil)
})

/* ---------- tabs (phone) ---------- */
const tabs = computed(() => [
  {
    id: 'extractions' as const,
    label: `${translate('oil.extractionsTab')} ${extractions.value.length}`,
  },
  ...(perField.value.length
    ? [
        {
          id: 'fields' as const,
          label: `${translate('oil.fieldsTab')} ${perField.value.length}`,
        },
      ]
    : []),
  { id: 'stock' as const, label: translate('oil.stockTab') },
])
const activeTab = computed(() =>
  tabs.value.some((tab) => tab.id === oilPeriod.tab) ? oilPeriod.tab : 'extractions',
)

/* ---------- stock ---------- */
const locations = computed(() =>
  farm.value.locations.slice().sort((left, right) => left.order - right.order),
)
const stock = computed(() =>
  stockLevels(
    farm.value.extractions,
    farm.value.stockMovements,
    startMonth.value,
    farm.value.transactions,
  ),
)
const stockRows = computed(() =>
  Object.entries(stock.value)
    .map(([value, byLoc]) => ({
      vintage: Number(value),
      byLoc,
      total: Object.values(byLoc).reduce((sum, x) => sum + x, 0),
    }))
    .filter(
      (stockRow) =>
        Math.abs(stockRow.total) > 0.001 ||
        Object.values(stockRow.byLoc).some((x) => Math.abs(x) > 0.001),
    )
    .sort((left, right) => right.vintage - left.vintage),
)
const usedLocations = computed(() =>
  locations.value.filter(
    (location) =>
      !location.archived || stockRows.value.some((stockRow) => stockRow.byLoc[location.id]),
  ),
)
const stockTotal = computed(() =>
  stockRows.value.reduce((sum, stockRow) => sum + stockRow.total, 0),
)

/** Oil sold or moved out that was never there: shown so it can be corrected. */
const missingNow = computed(() => shortfalls(stock.value))

/** A stock figure: "–" when empty, and a shortage shown exactly (never as "-0"). */
function stockText(kg: number | undefined) {
  if (kg == null || Math.abs(kg) < 0.0005) {
    return '–'
  }

  return kg < 0 ? `−${weight(-kg, 3)}` : weight(kg)
}

function missingLine(short: Shortfall) {
  const location = farm.value.locations.find((entry) => entry.id === short.locationId)

  return translate('shortfall.line', {
    place: location ? locationName(translate, location) : '?',
    season: seasonLabel(short.vintage),
    kg: weight(short.kg, 3),
    count: short.kg,
  })
}

const moveKind = ref<'transfer' | 'ownUse' | null>(null)
const tracked = computed(() => trackedVintages(farm.value.extractions, startMonth.value))
/** Recent stock movements, including oil sales (which are edited on the Money page). */
interface Move {
  movement?: StockMovement
  sale?: Transaction
  date: string
  vintage: number
  updatedAt: number
}
const movements = computed<Move[]>(() =>
  [
    ...farm.value.stockMovements.map((movement) => ({
      movement,
      date: movement.date,
      vintage: movement.vintage,
      updatedAt: movement.updatedAt,
    })),
    ...farm.value.transactions
      .filter(
        (x) => x.kind === 'sale' && x.vintage != null && !isUntrackedSale(x, tracked.value),
      )
      .map((x) => ({ sale: x, date: x.date, vintage: x.vintage!, updatedAt: x.updatedAt })),
  ]
    .sort(byNewest)
    .slice(0, 10),
)
function locName(id?: string) {
  const location = farm.value.locations.find((x) => x.id === id)
  return location ? locationName(translate, location) : '?'
}

function moveLine(movement: StockMovement) {
  return movement.kind === 'transfer'
    ? translate('move.transferLine', {
        kg: weight(movement.kg),
        from: locName(movement.fromLocationId),
        to: locName(movement.toLocationId),
      })
    : translate('move.ownUseLine', {
        kg: weight(movement.kg),
        from: locName(movement.fromLocationId),
      })
}

/* ---------- oil already sold or moved out ---------- */
/** What deleting a move would leave missing (e.g. oil sold from where it was moved to). */
const missing = ref<Shortfall[]>([])
const moveToRemove = ref<StockMovement | null>(null)

async function removeMove(movement: StockMovement, confirmed = false) {
  if (!confirmed) {
    const after = stockLevels(
      farm.value.extractions,
      farm.value.stockMovements.filter((entry) => entry.id !== movement.id),
      startMonth.value,
      farm.value.transactions,
    )
    missing.value = newShortfalls(stock.value, after)
    if (missing.value.length > 0) {
      moveToRemove.value = movement
      return
    }
  }
  const repo = farm.value.repo
  await repo.softDelete('stockMovements', movement.id)
  showToast({
    title: translate('journal.deleted'),
    action: {
      label: translate('common.undo'),
      run: () => void repo.restore('stockMovements', movement.id),
    },
  })
}

/** Read-only for people who may only see the Oil page. */
const canEditOil = computed(() => canDo(farm.value, 'oil', 'change'))

function openExtraction(id: string) {
  if (canEditOil.value) {
    void router.push(`/oil/${id}`)
  }
}
const canEditMoney = computed(() => canDo(farm.value, 'money', 'change'))

async function removeAnyway() {
  const movement = moveToRemove.value
  missing.value = []
  moveToRemove.value = null
  if (movement) {
    await removeMove(movement, true)
  }
}
</script>

<template>
  <main class="page oil">
    <header class="page-head">
      <h1>{{ $t('oil.title') }}</h1>
    </header>

    <div class="oil-bar">
      <RouterLink v-if="canEditOil" to="/oil/new" class="btn primary big"
        >+ {{ $t('oil.newExtraction') }}</RouterLink
      >
      <YearPicker v-model="season" :years="seasons" :label="$t('oil.season')" />
    </div>

    <!-- Season summary -->
    <section v-if="totals.count" class="card oil-summary">
      <div class="oil-stats">
        <div>
          <span class="muted small">{{ $t('oil.oil') }}</span>
          <strong>{{ weight(totals.oilKg, 0) }}</strong>
          <span class="muted small">{{ $t('common.kg') }}</span>
        </div>
        <div>
          <span class="muted small">{{ $t('oil.fruit') }}</span>
          <strong>{{ weight(totals.oliveKg, 0) }}</strong>
          <span class="muted small">{{ $t('common.kg') }}</span>
        </div>
        <div>
          <span class="muted small">{{ $t('oil.yield') }}</span>
          <strong>{{ yieldOf(totals.oliveKg, totals.oilKg) }}</strong>
          <span class="muted small">{{ seasonLabel(season) }}</span>
        </div>
        <div class="oil-stat-net">
          <span class="muted small">{{ $t('oil.net') }}</span>
          <strong>{{ weight(totals.netKg, 0) }}</strong>
          <span class="muted small">{{ $t('common.kg') }}</span>
        </div>
      </div>
      <p class="oil-summary-line small">
        <span class="muted"
          >{{ $t('oil.charges') }} {{ weight(totals.chargesKg) }} {{ $t('common.kg') }} ({{
            pct(totals.chargesKg, totals.oilKg)
          }})</span
        >
        <span class="oil-summary-net">
          ·
          <strong
            >{{ $t('oil.net') }} {{ weight(totals.netKg) }} {{ $t('common.kg') }}</strong
          ></span
        >
      </p>
    </section>

    <!-- Moving, using or selling olive oil: always at hand, not only under Stock -->
    <div
      v-if="stockRows.length && (canEditOil || canEditMoney)"
      class="add-row oil-actions"
      :class="`count-${(canEditOil ? 2 : 0) + (canEditMoney ? 1 : 0)}`"
    >
      <button
        v-if="canEditOil"
        type="button"
        class="btn small"
        :aria-label="$t('oil.transfer')"
        @click="moveKind = 'transfer'"
      >
        <AppIcon name="transfer" :size="18" /> {{ $t('oil.transferShort') }}
      </button>
      <button
        v-if="canEditOil"
        type="button"
        class="btn small"
        :aria-label="$t('oil.ownUse')"
        @click="moveKind = 'ownUse'"
      >
        <AppIcon name="gift" :size="18" /> {{ $t('oil.ownUseShort') }}
      </button>
      <RouterLink
        v-if="canEditMoney"
        to="/money/new/sale"
        class="btn small"
        :aria-label="$t('money.addSale')"
      >
        <OilDrop /> {{ $t('oil.sellShort') }}
      </RouterLink>
    </div>

    <!-- On a phone one part at a time; on a computer all of them side by side. -->
    <div
      v-sliding-mark="{ selector: 'button.selected' }"
      class="oil-tabs"
      role="tablist"
      :aria-label="$t('oil.parts')"
    >
      <button
        v-for="tab in tabs"
        :id="`oil-tab-${tab.id}`"
        :key="tab.id"
        type="button"
        role="tab"
        :class="{ selected: activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        :aria-controls="`oil-panel-${tab.id}`"
        @click="oilPeriod.tab = tab.id"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- On a computer the left column: extractions, then olive oil per field below them. -->
    <div class="oil-main">
      <!-- Extractions -->
      <section
        id="oil-panel-extractions"
        class="card oil-productions"
        :class="{ 'tab-hidden': activeTab !== 'extractions' }"
        role="tabpanel"
        aria-labelledby="oil-tab-extractions"
      >
        <h2 class="oil-panel-title">{{ $t('oil.extractions') }} · {{ extractions.length }}</h2>
        <p v-if="!extractions.length" class="muted">{{ $t('oil.noExtractions') }}</p>
        <ul v-if="extractions.length" class="list oil-x-cards">
          <li v-for="x in extractions" :key="x.id">
            <button
              type="button"
              class="x-card"
              :class="{ readonly: !canEditOil }"
              @click="openExtraction(x.id)"
            >
              <strong
                >{{ day(x.date)
                }}<template v-if="millName(x.millId)">
                  · {{ millName(x.millId) }}</template
                ></strong
              >
              <span>
                <span class="x-label">{{ $t('oil.fruit') }}</span> {{ weight(x.oliveKg, 0) }}
                {{ forwardArrow() }} <span class="x-label">{{ $t('oil.oil') }}</span>
                {{ weight(x.oilKg) }}
                {{ $t('common.kg') }}
                <span class="x-yield">· {{ yieldOf(x.oliveKg, x.oilKg) }}</span>
              </span>
              <small class="muted">
                <template v-if="x.charges.length"
                  >{{ $t('oil.charges') }} {{ chargeKg(chargesKg(x)) }} ({{
                    pct(chargesKg(x), x.oilKg)
                  }}) ·
                </template>
                {{ $t('oil.net') }} {{ weight(netOil(x)) }} {{ $t('common.kg') }}
                <template v-if="x.acidity != null">
                  · {{ $t('oil.acidity') }} {{ fmt(x.acidity, 2) }}</template
                >
              </small>
            </button>
          </li>
        </ul>
        <!-- On a computer only, where it fits: no scrolling box needed. -->
        <table v-if="extractions.length" class="grid oil-x-table">
          <thead>
            <tr>
              <th>{{ $t('oil.day') }}</th>
              <th>{{ $t('oil.mill') }}</th>
              <th>{{ $t('oil.fruit') }}</th>
              <th>{{ $t('oil.oil') }}</th>
              <th>{{ $t('oil.yield') }}</th>
              <th>{{ $t('oil.charges') }}</th>
              <th>{{ $t('oil.net') }}</th>
              <th>{{ $t('oil.acidity') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="x in extractions"
              :key="x.id"
              :class="{ clickable: canEditOil }"
              @click="openExtraction(x.id)"
            >
              <th>
                <RouterLink v-if="canEditOil" :to="`/oil/${x.id}`">{{
                  shortDay(x.date)
                }}</RouterLink>
                <template v-else>{{ shortDay(x.date) }}</template>
              </th>
              <td class="muted">{{ millName(x.millId) ?? '–' }}</td>
              <td>{{ weight(x.oliveKg, 0) }}</td>
              <td>
                <strong>{{ weight(x.oilKg) }}</strong>
              </td>
              <td>{{ yieldOf(x.oliveKg, x.oilKg) }}</td>
              <td class="muted">{{ x.charges.length ? chargeKg(chargesKg(x)) : '–' }}</td>
              <td>{{ weight(netOil(x)) }}</td>
              <td class="muted">{{ x.acidity == null ? '–' : fmt(x.acidity, 2) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Oil per field -->
      <section
        v-if="perField.length"
        id="oil-panel-fields"
        class="card oil-fields"
        :class="{ 'tab-hidden': activeTab !== 'fields' }"
        role="tabpanel"
        aria-labelledby="oil-tab-fields"
      >
        <h2 class="oil-panel-title">{{ $t('oil.fieldsEstimate') }}</h2>
        <ul class="field-shares">
          <li v-for="f in perField" :key="f.field.id">
            <div class="row-between">
              <span>{{ f.field.name }}</span>
              <strong>≈ {{ weight(f.oil) }} {{ $t('common.kg') }}</strong>
            </div>
            <div class="field-share-track" aria-hidden="true">
              <span :style="{ width: `${(f.oil / perField[0].oil) * 100}%` }"></span>
            </div>
            <small v-if="f.perTree != null" class="muted">{{
              $t('oil.perTree', { kg: weight(f.perTree, 2) })
            }}</small>
          </li>
        </ul>
      </section>
    </div>

    <!-- Stock -->
    <section
      id="oil-panel-stock"
      class="card oil-stock"
      :class="{ 'tab-hidden': activeTab !== 'stock' }"
      role="tabpanel"
      aria-labelledby="oil-tab-stock"
    >
      <h2 class="oil-panel-title">{{ $t('oil.stock') }}</h2>
      <p v-if="!stockRows.length" class="muted">{{ $t('oil.noStock') }}</p>
      <!-- Drags past its end go on to the neighbouring page (PageSwiper). -->
      <div v-else class="table-wrap swipe-through">
        <table class="grid">
          <thead>
            <tr>
              <th>{{ $t('oil.season') }}</th>
              <th v-for="l in usedLocations" :key="l.id">{{ locationName($t, l) }}</th>
              <th>{{ $t('oil.total') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in stockRows" :key="r.vintage">
              <th>{{ seasonLabel(r.vintage) }}</th>
              <td
                v-for="l in usedLocations"
                :key="l.id"
                :class="{ short: (r.byLoc[l.id] ?? 0) < -0.0005 }"
              >
                {{ stockText(r.byLoc[l.id]) }}
              </td>
              <td :class="{ short: r.total < -0.0005 }">
                <strong>{{ stockText(r.total) }}</strong>
              </td>
            </tr>
          </tbody>
          <tfoot v-if="stockRows.length > 1">
            <tr>
              <th>{{ $t('oil.total') }}</th>
              <td v-for="l in usedLocations" :key="l.id">
                {{ stockText(stockRows.reduce((s, r) => s + (r.byLoc[l.id] ?? 0), 0)) }}
              </td>
              <td>
                <strong>{{ stockText(stockTotal) }}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div v-if="missingNow.length > 0" class="shortfall-note" role="note">
        <strong>{{ $t('shortfall.noteTitle') }}</strong>
        <ul class="shortfall-list">
          <li v-for="short in missingNow" :key="`${short.vintage}-${short.locationId}`">
            {{ missingLine(short) }}
          </li>
        </ul>
        <p class="small">{{ $t('shortfall.fix') }}</p>
      </div>
      <template v-if="movements.length">
        <span class="label">{{ $t('oil.movements') }}</span>
        <ul class="list moves">
          <li v-for="mv in movements" :key="(mv.movement ?? mv.sale)!.id" class="row-between">
            <span>
              <small class="muted">{{ day(mv.date) }} · {{ seasonLabel(mv.vintage) }}</small
              ><br />
              <template v-if="mv.movement">{{ moveLine(mv.movement) }}</template>
              <RouterLink
                v-else-if="canEditMoney"
                class="move-link"
                :to="`/money/${mv.sale!.id}`"
              >
                {{ $t('oil.saleLine', { kg: weight(mv.sale!.kg ?? 0), party: mv.sale!.party || '–' }) }}
                <AppIcon name="chevronRight" :size="20" class="chevron" />
              </RouterLink>
              <template v-else>
                {{ $t('oil.saleLine', { kg: weight(mv.sale!.kg ?? 0), party: mv.sale!.party || '–' }) }}
              </template>
            </span>
            <button
              v-if="mv.movement && canEditOil"
              type="button"
              class="icon-btn"
              :aria-label="$t('common.delete')"
              @click="removeMove(mv.movement)"
            >
              <AppIcon name="trash" :size="20" />
            </button>
          </li>
        </ul>
      </template>
    </section>

    <StockMoveModal v-if="moveKind" :kind="moveKind" :stock="stock" @close="moveKind = null" />
    <ShortfallModal
      v-if="missing.length > 0"
      :missing="missing"
      :confirm-label="$t('shortfall.deleteAnyway')"
      @confirm="removeAnyway"
      @close="missing = []"
    />
  </main>
</template>
