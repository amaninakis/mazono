<script setup lang="ts">
import type { DateOrderPref, InputKind, Language, NumberStyle, TaskType } from '../core/types'
import type { IconName } from '../ui/icons'
import { useTranslation } from 'i18next-vue'
import { computed, nextTick, onBeforeUnmount, reactive, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { currencyOptions } from '../core/currency'
import { numericDate, parseISODate, todayISO } from '../core/dates'
import { TASK_COLORS, TASK_ICONS, UNIT_PRESETS } from '../core/defaults'
import { type DisplayChoices, shownDisplay } from '../core/displayChoices'
import { earlierYearsWithWork, moveOnePlace } from '../core/fieldOrder'
import { currencySymbol, formatNumber, monthName } from '../core/format'
import { dateLocaleFor, numberLocaleFor, resolvedDateOrder } from '../core/locale'
import { unitWeights } from '../core/oil'
import { parseDecimal } from '../core/progress'
import { taskIconName } from '../core/taskIcons'
import { halfPairs } from '../core/unitFamilies'
import { presetPlural, unitInUse } from '../core/units'
import { roundKg } from '../core/weight'
import { localDb } from '../db/db'
import { importFarm } from '../db/repo'
import {
  chooseLanguage,
  dateLocale,
  dateOrder,
  formatLocale,
  LANGUAGES,
  locale,
  saveKg,
  showKg,
} from '../i18n'
import { account, myName, setMyName } from '../sync/account'
import AccountCard from '../ui/AccountCard.vue'
import AppIcon from '../ui/AppIcon.vue'
import AppLogo from '../ui/AppLogo.vue'
import AppModal from '../ui/AppModal.vue'
import DevicesCard from '../ui/DevicesCard.vue'
import { chooseDisplay, phoneDisplay } from '../ui/displayChoices'
import { canDo, categoryName, chargeName, locationName, taskName, useFarm } from '../ui/farm'
import { EASE_OUT, mayMove } from '../ui/motion'
import OpenSourceCard from '../ui/OpenSourceCard.vue'
import PasskeysCard from '../ui/PasskeysCard.vue'
import PushCard from '../ui/PushCard.vue'
import { forwardSign } from '../ui/rtl'
import SecurityCard from '../ui/SecurityCard.vue'
import ServerAccountsCard from '../ui/ServerAccountsCard.vue'
import ServerBackupsCard from '../ui/ServerBackupsCard.vue'
import SettingInput from '../ui/SettingInput.vue'
import { vSlidingMark } from '../ui/slidingMark'
import TaskIcon from '../ui/TaskIcon.vue'
import { setTheme, THEME_CHOICES, themeChoice } from '../ui/theme'
import { showToast } from '../ui/toast'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import UpdateNotice from '../ui/UpdateNotice.vue'
import UsersCard from '../ui/UsersCard.vue'

/** The grove data on this phone (picked before the app started). */
const db = localDb()

const { t: translate } = useTranslation()
const farm = useFarm()
const repo = computed(() => farm.value.repo)
const settings = computed(() => farm.value.settings)
const showArchived = ref(false)
const newField = ref({ name: '', trees: '' })
const newUnit = ref('')
const kinds: InputKind[] = ['harvest', 'trees', 'quantity', 'done']
const version = APP_VERSION

const months = computed(() =>
  Array.from({ length: 12 }, (_, i) => ({
    number: i + 1,
    short: new Intl.DateTimeFormat(dateLocale.value, { month: 'short' }).format(
      new Date(2024, i, 1),
    ),
    long: monthName(i + 1, dateLocale.value),
  })),
)

const currencies = computed(() => currencyOptions(locale.value, settings.value.currency))

/**
 * Number styles to choose from, each shown as it writes 1234,5; "Automatic" with this phone's.
 */
const numberOptions = computed(() =>
  (['auto', 'comma', 'point', 'space'] as NumberStyle[]).map((style) => ({
    value: style,
    example: new Intl.NumberFormat(
      numberLocaleFor(locale.value as Language, style, browserLanguages(), timeZone()),
    ).format(1234.5),
  })),
)

/** Date orders to choose from, each shown with 15 November 2026. */
const dateOptions = computed(() =>
  (['auto', 'dmy', 'mdy', 'ymd'] as DateOrderPref[]).map((order) => {
    const dates = dateLocaleFor(
      locale.value as Language,
      order,
      browserLanguages(),
      timeZone(),
    )

    return {
      value: order,
      example: numericDate(new Date(2026, 10, 15), resolvedDateOrder(order, dates), dates),
    }
  }),
)

function browserLanguages(): readonly string[] {
  return navigator.languages ?? [navigator.language]
}

function timeZone() {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone
}

/** A weight typed in the unit shown, in kilos (undefined when the box is empty). */
function typedKg(text: string) {
  const value = parseDecimal(text)
  return value == null ? undefined : roundKg(saveKg(value))
}

function visible<T extends { archived: boolean }>(rows: T[]) {
  return rows.filter((row) => showArchived.value || !row.archived)
}
const fieldList = computed(() =>
  visible(farm.value.fields).sort((left, right) => left.order - right.order),
)

/**
 * Changing the order of the fields happens on its own screen with arrows ("Change order"):
 * it is done rarely, and arrows are plainer than dragging. Every move is saved at once and
 * the moved field lights up for a moment.
 */
const reorderingFields = ref(false)
const movedFieldId = ref<string>()
let movedTimer: ReturnType<typeof setTimeout> | undefined
function byOrder<T extends { order: number }>(rows: T[]) {
  return [...rows].sort((left, right) => left.order - right.order)
}
const fieldsToOrder = computed(() =>
  byOrder(farm.value.fields.filter((field) => !field.archived)),
)
/** Earlier farming years the "order from your work" can learn from. */
const yearsToLearnFrom = computed(() =>
  earlierYearsWithWork(farm.value.entries, todayISO(), settings.value.seasonStartMonth),
)

async function moveField(index: number, step: -1 | 1) {
  const active = fieldsToOrder.value
  const moved = moveOnePlace(active, index, step)
  if (moved === active) {
    return
  }
  movedFieldId.value = active[index].id
  clearTimeout(movedTimer)
  movedTimer = setTimeout(() => {
    movedFieldId.value = undefined
  }, 1200)
  // Archived fields keep their order after the others.
  const all = [...moved, ...byOrder(farm.value.fields.filter((field) => field.archived))]
  await Promise.all(
    all.map(async (field, order) =>
      field.order === order
        ? undefined
        : await repo.value.update('fields', field.id, { order }),
    ),
  )
}
onBeforeUnmount(() => clearTimeout(movedTimer))

const unitList = computed(() => visible(farm.value.units))
/** Units some work or pressing uses: those can only be archived, the rest can be deleted. */
const unitsInUse = computed(
  () =>
    new Set(
      farm.value.units
        .filter((unit) => unitInUse(unit.id, farm.value.entries, farm.value.extractions))
        .map((unit) => unit.id),
    ),
)

/** A new name drops a plural typed for the old one: the plural is made from the name. */
async function renameUnit(id: string, typed: string) {
  const name = typed.trim()
  if (name) {
    await repo.value.update('units', id, { name, pluralName: undefined })
  }
}

async function deleteUnit(id: string, name: string) {
  await repo.value.softDelete('units', id)
  showToast({
    title: translate('settings.unitDeleted', { name }),
    action: {
      label: translate('common.undo'),
      run: () => void repo.value.restore('units', id),
    },
  })
}
const typeList = computed(() =>
  visible(farm.value.taskTypes).sort((left, right) => left.order - right.order),
)
const millList = computed(() => visible(farm.value.mills))
const chargeList = computed(() =>
  visible(farm.value.chargeTypes).sort((left, right) => left.order - right.order),
)
const locationList = computed(() =>
  visible(farm.value.locations).sort((left, right) => left.order - right.order),
)
const weights = computed(() => unitWeights(farm.value.units, farm.value.extractions))
const newMill = ref('')
const newCategory = ref<Record<'expense' | 'income', string>>({ expense: '', income: '' })
function categoryList(kind: 'expense' | 'income') {
  return visible(farm.value.categories.filter((category) => category.kind === kind)).sort(
    (left, right) => left.order - right.order,
  )
}

async function addCategory(kind: 'expense' | 'income') {
  const name = newCategory.value[kind].trim()
  if (!name) {
    return
  }
  await repo.value.put('categories', {
    kind,
    name,
    archived: false,
    order: farm.value.categories.length,
  })
  newCategory.value[kind] = ''
}
const newChargeName = ref('')
const newLocation = ref('')

async function addMill() {
  if (!newMill.value.trim()) {
    return
  }
  await repo.value.put('mills', { name: newMill.value.trim(), archived: false })
  newMill.value = ''
}

async function addChargeType() {
  if (!newChargeName.value.trim()) {
    return
  }
  await repo.value.put('chargeTypes', {
    name: newChargeName.value.trim(),
    archived: false,
    order: farm.value.chargeTypes.length,
  })
  newChargeName.value = ''
}

async function addLocation() {
  if (!newLocation.value.trim()) {
    return
  }
  await repo.value.put('locations', {
    name: newLocation.value.trim(),
    archived: false,
    order: farm.value.locations.length,
  })
  newLocation.value = ''
}

function renameBuiltin(
  table: 'chargeTypes' | 'locations' | 'categories',
  id: string,
  current: string,
  event: Event,
) {
  const value = val(event).trim()
  if (value && value !== current) {
    void repo.value.update(table, id, { name: value })
  }
}

function val(event: Event) {
  return (event.target as HTMLInputElement).value
}

/** The name in the greeting; kept on the phone even when the server cannot be reached. */
async function saveYourName(event: Event) {
  try {
    await setMyName(val(event))
  } catch {
    showToast({ title: translate('settings.yourNameNotSaved') })
  }
}

async function addField() {
  if (!newField.value.name.trim()) {
    return
  }
  await repo.value.addField({
    name: newField.value.name.trim(),
    trees: Math.round(parseDecimal(newField.value.trees) ?? 0),
    archived: false,
    order: farm.value.fields.length,
  })
  newField.value = { name: '', trees: '' }
}

async function addUnit() {
  if (!newUnit.value.trim()) {
    return
  }
  await repo.value.addUnit({
    name: newUnit.value.trim(),
    isDefault: farm.value.units.length === 0,
    archived: false,
  })
  newUnit.value = ''
}

/** Ready-made units this grove does not have yet (by name, in the app language). */
const unitSuggestions = computed(() => {
  const have = new Set(farm.value.units.map((unit) => unit.name.trim().toLowerCase()))

  return UNIT_PRESETS.map((preset) => translate(`unitPreset.${preset.key}`)).filter(
    (name) => !have.has(name.toLowerCase()),
  )
})

async function addPresetUnit(name: string) {
  const added = await repo.value.addUnit({
    name,
    pluralName: presetPlural(name),
    isDefault: farm.value.units.length === 0,
    archived: false,
  })
  // A ready-made half sack goes with the sack (or the other way round), as in setup.
  const pair = presetHalfPair()
  if (pair && [pair.half.id, pair.full.id].includes(added.id) && !pair.half.halfOf) {
    await linkHalf(pair.half.id, pair.full.id)
  }
}

/* ---------- half units (core/unitFamilies.ts) ---------- */

const pairs = computed(() => halfPairs(farm.value.units))

function unitById(id: string | undefined) {
  return farm.value.units.find((unit) => unit.id === id)
}

/** Units this one can be the half of: not halves themselves, and not taken by another half. */
function halfOfChoices(unitId: string) {
  const takenBy = new Map([...pairs.value].map(([half, full]) => [full, half]))

  return unitList.value.filter(
    (unit) =>
      unit.id !== unitId &&
      !unit.halfOf &&
      (!takenBy.has(unit.id) || takenBy.get(unit.id) === unitId),
  )
}

/** A unit that has a half linked to it cannot be a half itself. */
function isFullOfPair(unitId: string) {
  return [...pairs.value.values()].includes(unitId)
}

function canBeHalf(unitId: string) {
  return !isFullOfPair(unitId) && halfOfChoices(unitId).length > 0
}

/** Unlinked units show "Is it half of another unit?" until tapped, to keep the list short. */
const halfOfOpen = reactive(new Set<string>())

async function linkHalf(halfId: string, fullId: string) {
  await repo.value.update('units', halfId, { halfOf: fullId || undefined })
}

/** The ready-made half sack and sack of this grove, by name, when both are there. */
function presetHalfPair() {
  const byName = new Map(
    farm.value.units
      .filter((unit) => !unit.archived)
      .map((unit) => [unit.name.trim().toLowerCase(), unit]),
  )
  const half = byName.get(translate('unitPreset.halfSack').toLowerCase())
  const full = byName.get(translate('unitPreset.sack').toLowerCase())

  return half && full ? { half, full } : undefined
}

/** Groves from before linking: offer to link their half sack to their sack. */
const halfToLink = computed(() => {
  const pair = presetHalfPair()
  if (!pair || pair.half.halfOf || isFullOfPair(pair.full.id) || pair.full.halfOf) {
    return undefined
  }

  return pair
})

async function addTaskType() {
  const value = farm.value.taskTypes.length
  await repo.value.addTaskType({
    name: translate('task.new'),
    inputKind: 'trees',
    color: TASK_COLORS[value % TASK_COLORS.length],
    icon: TASK_ICONS[(value + 4) % TASK_ICONS.length],
    activeMonths: [],
    archived: false,
    order: value,
  })
}

function renameType(x: TaskType, event: Event) {
  const value = val(event).trim()
  if (value && value !== taskName(translate, x)) {
    void repo.value.update('taskTypes', x.id, { name: value })
  }
}

function toggleMonth(x: TaskType, month: number) {
  const on = x.activeMonths.includes(month)
  void repo.value.update('taskTypes', x.id, {
    activeMonths: on
      ? x.activeMonths.filter((value) => value !== month)
      : [...x.activeMonths, month].sort((left, right) => left - right),
  })
}

async function exportData() {
  const data = await repo.value.exportAll()
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `mazono-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(link.href)
  saveLastExport(todayISO())
}

/*
 * Without a server the file is the grove's only copy, so the list says when it was last saved.
 * Kept on this phone, per grove.
 */
const lastExportKey = computed(() => `mazono.lastExport.${repo.value.farmId}`)
const lastExport = ref<string | null>(readLastExport())

function readLastExport(): string | null {
  try {
    return localStorage.getItem(lastExportKey.value)
  } catch {
    return null
  }
}

function saveLastExport(date: string) {
  lastExport.value = date

  try {
    localStorage.setItem(lastExportKey.value, date)
  } catch {
    // private browsing: remembered until the app is closed
  }
}

watch(lastExportKey, () => (lastExport.value = readLastExport()))

const lastExportText = computed(() =>
  lastExport.value
    ? numericDate(parseISODate(lastExport.value), dateOrder.value, dateLocale.value)
    : undefined,
)

const fileSummary = computed(() => {
  if (account.mode === 'server') {
    return translate('settings.summary.file')
  }

  return lastExportText.value
    ? translate('settings.summary.fileSaved', { date: lastExportText.value })
    : translate('settings.summary.fileNever')
})

/** Backup file waiting for the user to confirm the restore. */
const pendingImport = ref<File | null>(null)

function importData(event: Event) {
  const input = event.target as HTMLInputElement
  pendingImport.value = input.files?.[0] ?? null
  input.value = ''
}

async function confirmImport() {
  const file = pendingImport.value
  pendingImport.value = null
  if (!file) {
    return
  }

  try {
    await importFarm(JSON.parse(await file.text()))
    showToast({ title: translate('settings.importDone') })
  } catch {
    showToast({ title: translate('settings.importFailed') })
  }
}

const canSeeSettings = computed(() => canDo(farm.value, 'settings'))
const canEditSettings = computed(() => canDo(farm.value, 'settings', 'change'))

/**
 * How numbers, dates and the yield are written: this phone's choice. Whoever may change the
 * grove's settings also sets the grove's choice, the starting point for everyone who has not
 * chosen (core/displayChoices.ts).
 */
const display = computed(() => shownDisplay(phoneDisplay.value, settings.value))

function changeDisplay(choice: DisplayChoices) {
  chooseDisplay(choice)
  if (canEditSettings.value) {
    void repo.value.updateSettings(choice)
  }
}

function changeLang(language: Language) {
  chooseLanguage(language)
  if (canEditSettings.value) {
    // Also the starting language for phones of this grove that have not chosen one.
    void repo.value.updateSettings({ language })
  }
}

/** Backups and people are for the grove's administrators. */
const isAdmin = computed(() => farm.value.access.role === 'admin')

/* ---------- sections: a short list first, one section per page ---------- */
const route = useRoute()
const router = useRouter()
const section = computed(() => (route.params.section as string | undefined) || undefined)
const pageElement = useTemplateRef<HTMLElement>('pageElement')

// Settings stays one page while its sections change (core/pages.ts pageKey), so what each
// section had open starts closed again, and the new section comes in (ui/motion.ts).
watch(section, async (now) => {
  reorderingFields.value = false
  showArchived.value = false
  await nextTick()
  showSection(now ? 1 : -1)
})

/**
 * A section, or the list, comes in: on a computer, where the list stays on the left, the
 * section fades in rising a little; on a phone it slides in from the side it lies on (a
 * section from the end, the list back from the start).
 */
function showSection(way: 1 | -1) {
  const page = pageElement.value
  if (!page || !mayMove()) {
    return
  }
  const menu = page.querySelector<HTMLElement>('.settings-menu')
  const listStays = menu !== null && getComputedStyle(menu).display !== 'none' && way === 1
  const shown = [...page.children].filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      child !== page.firstElementChild &&
      (listStays ? child !== menu : true) &&
      getComputedStyle(child).display !== 'none',
  )
  const from = listStays ? 'translateY(8px)' : `translateX(${way * forwardSign() * 24}px)`

  for (const element of shown) {
    element.animate(
      [
        { opacity: 0, transform: from },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration: 200,
        easing: EASE_OUT,
      },
    )
  }
}

type SectionKey =
  | 'account'
  | 'fields'
  | 'people'
  | 'oil'
  | 'units'
  | 'tasks'
  | 'money'
  | 'grove'
  | 'file'
  | 'general'
  | 'security'
  | 'server'
  | 'about'

interface SectionItem {
  key: SectionKey
  icon: IconName
  title: string
  summary: string
  /** Something new to look at (Security). */
  dot?: boolean
}

/** One group of the list, under its heading (none for the account and About). */
interface SectionGroup {
  heading?: string
  items: SectionItem[]
}

/** Sections of the grove's own settings (need settings access). */
const GROVE_SECTIONS: SectionKey[] = ['fields', 'oil', 'units', 'tasks', 'money', 'grove']

/** Sections with lists that can hide archived rows. */
const ARCHIVE_SECTIONS: SectionKey[] = ['units', 'oil', 'money', 'tasks']

const REPO_URL = 'https://github.com/amaninakis/mazono'
/** Mazono's website, shown under the version (a name, not a text to translate). */
const SITE_URL = 'https://mazono.cc'

/** The yield format matters only to people who see olive oil or reports. */
const seesYields = computed(() => canDo(farm.value, 'oil') || canDo(farm.value, 'reports'))

/**
 * Without a server the grove is only on this device, so there is no one else to tell about.
 */
const displayHelp = computed(() => {
  if (account.mode !== 'server') {
    return undefined
  }

  return translate(
    canEditSettings.value ? 'settings.displayHelpGrove' : 'settings.displayHelp',
  )
})

function activeCount(rows: { archived: boolean }[]) {
  return rows.filter((row) => !row.archived).length
}

function count(key: string, value: number) {
  return translate(key, { count: value })
}

/**
 * The list, in the order of docs/DESIGN.md → Settings: the account; the grove's sections, used
 * most first; this phone's choices; the server's (installation administrator); About.
 */
const sectionGroups = computed<SectionGroup[]>(() => {
  const server = account.mode === 'server'
  const groups: SectionGroup[] = []

  if (server && account.user) {
    groups.push({
      items: [
        {
          key: 'account',
          icon: 'user',
          title: translate('account.title'),
          summary: myName.value
            ? `${myName.value} · ${account.user.username}`
            : account.user.username,
        },
      ],
    })
  }

  groups.push({ heading: farm.value.farmName, items: groveSections() })
  groups.push({
    heading: translate('settings.groupDevice'),
    items: [
      {
        key: 'general',
        icon: 'device',
        title: translate('settings.general'),
        summary: [
          LANGUAGES.find((language) => language.code === locale.value)?.label,
          translate(`settings.theme_${themeChoice.value}`),
        ].join(' · '),
      },
    ],
  })

  if (server && account.user?.isOwner) {
    groups.push({
      heading: translate('settings.groupServer'),
      items: [
        {
          key: 'security',
          icon: 'shield',
          title: translate('security.title'),
          summary: account.security.unseen
            ? translate('security.summaryNew', { count: account.security.unseen })
            : translate('security.summaryNone'),
          dot: account.security.unseen > 0,
        },
        {
          key: 'server',
          icon: 'server',
          title: translate('settings.serverSection'),
          summary: translate('settings.summary.server'),
        },
      ],
    })
  }

  groups.push({
    items: [
      {
        key: 'about',
        icon: 'info',
        title: translate('settings.aboutSection'),
        summary: translate('settings.summary.about', { version }),
      },
    ],
  })

  return groups.filter((group) => group.items.length)
})

/** The grove's sections, most used first, as far as this person may see them. */
function groveSections(): SectionItem[] {
  const fields = farm.value.fields.filter((field) => !field.archived)
  const trees = fields.reduce((sum, field) => sum + (field.trees ?? 0), 0)
  const mayManage = isAdmin.value
  const candidates: { shown: boolean; item: SectionItem }[] = [
    {
      shown: canSeeSettings.value,
      item: {
        key: 'fields',
        icon: 'fields',
        title: translate('settings.fields'),
        summary: `${count('settings.summary.fields', fields.length)} · ${count('settings.summary.trees', trees)}`,
      },
    },
    {
      shown: account.mode === 'server' && mayManage,
      item: {
        key: 'people',
        icon: 'users',
        title: translate('users.title'),
        summary: translate('settings.summary.people'),
      },
    },
    {
      // Also for people who see olive oil but not the grove's settings: their yield format.
      shown: canSeeSettings.value || seesYields.value,
      item: {
        key: 'oil',
        icon: 'oil',
        title: translate('settings.oilSection'),
        summary: canSeeSettings.value
          ? [
              count('settings.summary.mills', activeCount(farm.value.mills)),
              count('settings.summary.charges', activeCount(farm.value.chargeTypes)),
              count('settings.summary.locations', activeCount(farm.value.locations)),
            ].join(' · ')
          : translate(
              display.value.yieldFormat === 'ratio'
                ? 'settings.yieldRatio'
                : 'settings.yieldPercent',
            ),
      },
    },
    {
      shown: canSeeSettings.value,
      item: {
        key: 'units',
        icon: 'sack',
        title: translate('settings.units'),
        summary: farm.value.units
          .filter((unit) => !unit.archived)
          .map((unit) => unit.name)
          .join(', '),
      },
    },
    {
      shown: canSeeSettings.value,
      item: {
        key: 'tasks',
        icon: 'tasks',
        title: translate('settings.workSection'),
        summary: farm.value.taskTypes
          .filter((type) => !type.archived)
          .sort((left, right) => left.order - right.order)
          .map((type) => taskName(translate, type))
          .join(', '),
      },
    },
    {
      shown: canSeeSettings.value,
      item: {
        key: 'money',
        icon: 'money',
        title: translate('settings.finance'),
        summary: `${currencySymbol(formatLocale.value, settings.value.currency)} · ${count('settings.summary.categories', activeCount(farm.value.categories))}`,
      },
    },
    {
      shown: canSeeSettings.value,
      item: {
        key: 'grove',
        icon: 'settings',
        title: translate('settings.groveSection'),
        summary: [
          farm.value.farmName,
          translate(
            settings.value.weightUnit === 'lb' ? 'settings.weightLb' : 'settings.weightKg',
          ),
          monthName(settings.value.seasonStartMonth, dateLocale.value),
        ].join(' · '),
      },
    },
    {
      shown: mayManage,
      item: {
        key: 'file',
        icon: 'backup',
        title: translate('settings.fileSection'),
        summary: fileSummary.value,
      },
    },
  ]

  return candidates.filter((candidate) => candidate.shown).map((candidate) => candidate.item)
}

/** Your name: with the account when there is one (it follows you), else under General. */
const nameSection = computed<SectionKey>(() =>
  account.mode === 'server' && account.user ? 'account' : 'general',
)

const sections = computed(() => sectionGroups.value.flatMap((group) => group.items))
const current = computed(() => sections.value.find((item) => item.key === section.value))
const isGroveSection = computed(() => GROVE_SECTIONS.includes(section.value as SectionKey))

// A section that is not there (old link, or no access to it): back to the list.
watch(
  [section, current],
  ([key, item]) => {
    if (key && !item) {
      void router.replace('/settings')
    }
  },
  { immediate: true },
)
</script>

<template>
  <main ref="pageElement" class="page settings" :class="{ 'in-section': section }">
    <header class="page-head">
      <RouterLink v-if="section" to="/settings" class="back-link">
        <AppIcon name="chevronLeft" :size="24" /><span class="back-text">{{
          $t('settings.title')
        }}</span>
      </RouterLink>
      <h1>{{ current?.title ?? $t('settings.title') }}</h1>
    </header>

    <AccountCard v-if="section === 'account' && account.mode === 'server' && account.user" />
    <section v-if="section === nameSection" class="card">
      <label class="label" for="s-your-name">{{ $t('settings.yourName') }}</label>
      <SettingInput
        id="s-your-name"
        class="input"
        autocomplete="given-name"
        maxlength="60"
        :value="myName"
        :placeholder="account.user?.username"
        @blur="saveYourName"
      />
      <p class="hint">{{ $t('settings.yourNameHelp') }}</p>
    </section>
    <PasskeysCard v-if="section === 'account' && account.mode === 'server' && account.user" />
    <DevicesCard v-if="section === 'account' && account.mode === 'server' && account.user" />
    <UsersCard v-if="section === 'people' && account.mode === 'server' && isAdmin" />
    <SecurityCard
      v-if="section === 'security' && account.mode === 'server' && account.user?.isOwner"
    />
    <PushCard
      v-if="section === 'security' && account.mode === 'server' && account.user?.isOwner"
    />

    <!-- Personal choices, kept on this phone: for everyone, even without access to the grove's. -->
    <section v-if="section === 'general'" class="card">
      <h2>{{ $t('settings.language') }}</h2>
      <div class="chips" role="radiogroup" :aria-label="$t('settings.language')">
        <button
          v-for="l in LANGUAGES"
          :key="l.code"
          type="button"
          role="radio"
          class="chip"
          :class="[{ selected: locale === l.code }]"
          :aria-checked="locale === l.code"
          @click="changeLang(l.code)"
        >
          {{ l.label }}
        </button>
      </div>
      <p class="hint">{{ $t('settings.languageHelp') }}</p>
    </section>

    <section v-if="section === 'general'" class="card">
      <h2>{{ $t('settings.theme') }}</h2>
      <div class="chips" role="radiogroup" :aria-label="$t('settings.theme')">
        <button
          v-for="choice in THEME_CHOICES"
          :key="choice"
          type="button"
          role="radio"
          class="chip"
          :class="[{ selected: themeChoice === choice }]"
          :aria-checked="themeChoice === choice"
          @click="setTheme(choice)"
        >
          {{ $t(`settings.theme_${choice}`) }}
        </button>
      </div>
      <p class="hint">{{ $t('settings.themeHelp') }}</p>
    </section>

    <section v-if="section === 'general'" class="card">
      <h2>{{ $t('settings.displaySection') }}</h2>
      <label class="label" for="s-numbers">{{ $t('settings.numberFormat') }}</label>
      <select
        id="s-numbers"
        class="input select"
        :value="display.numberStyle"
        @change="(e) => changeDisplay({ numberStyle: val(e) as NumberStyle })"
      >
        <option v-for="o in numberOptions" :key="o.value" :value="o.value">
          {{ o.value === 'auto' ? `${$t('settings.format_auto')} (${o.example})` : o.example }}
        </option>
      </select>
      <label class="label" for="s-dates">{{ $t('settings.dateFormat') }}</label>
      <select
        id="s-dates"
        class="input select"
        :value="display.dateOrder"
        @change="(e) => changeDisplay({ dateOrder: val(e) as DateOrderPref })"
      >
        <option v-for="o in dateOptions" :key="o.value" :value="o.value">
          {{ o.value === 'auto' ? `${$t('settings.format_auto')} (${o.example})` : o.example }}
        </option>
      </select>
      <p v-if="displayHelp" class="hint">{{ displayHelp }}</p>
    </section>

    <UpdateNotice v-if="!section" compact />

    <div
      v-sliding-mark="{ selector: '.settings-row[aria-current=page]', inset: 4 }"
      class="settings-menu"
    >
      <template v-for="(group, index) in sectionGroups" :key="index">
        <p v-if="group.heading" class="settings-group">{{ group.heading }}</p>
        <nav class="settings-nav" :aria-label="group.heading ?? $t('settings.sections')">
          <RouterLink
            v-for="item in group.items"
            :key="item.key"
            :to="`/settings/${item.key}`"
            class="settings-row"
            :aria-current="section === item.key ? 'page' : undefined"
          >
            <span class="settings-icon"><AppIcon :name="item.icon" :size="20" /></span>
            <span class="settings-text">
              <span class="settings-name"
                >{{ item.title }}
                <span v-if="item.dot" class="dot" :aria-label="$t('security.dot')"></span
              ></span>
              <small class="muted">{{ item.summary }}</small>
            </span>
            <AppIcon name="chevronRight" :size="20" class="chevron" />
          </RouterLink>
        </nav>
      </template>
    </div>

    <!-- Each person's own (core/displayChoices.ts), where people look for it: with the olive oil. -->
    <section v-if="section === 'oil' && seesYields" class="card">
      <span class="label">{{ $t('settings.yieldFormat') }}</span>
      <div class="chips" role="radiogroup" :aria-label="$t('settings.yieldFormat')">
        <button
          v-for="f in ['ratio', 'percent'] as const"
          :key="f"
          type="button"
          role="radio"
          class="chip"
          :class="[{ selected: display.yieldFormat === f }]"
          :aria-checked="display.yieldFormat === f"
          @click="changeDisplay({ yieldFormat: f })"
        >
          {{ $t(f === 'ratio' ? 'settings.yieldRatio' : 'settings.yieldPercent') }}
        </button>
      </div>
      <p v-if="displayHelp" class="hint">{{ displayHelp }}</p>
    </section>

    <!-- The grove's settings: hidden, or shown read-only, for people without access to them. -->
    <fieldset
      v-if="canSeeSettings && isGroveSection"
      class="plain"
      :disabled="!canEditSettings"
    >
      <section v-if="section === 'grove'" class="card">
        <label class="label" for="s-farm">{{ $t('settings.farmName') }}</label>
        <SettingInput
          id="s-farm"
          class="input"
          :value="farm.farmName"
          @blur="(e) => val(e).trim() && db.farms.update(repo.farmId, { name: val(e).trim() })"
        />
        <label class="label" for="s-season">{{ $t('settings.seasonStart') }}</label>
        <select
          id="s-season"
          class="input select"
          :value="settings.seasonStartMonth"
          @change="(e) => repo.updateSettings({ seasonStartMonth: Number(val(e)) })"
        >
          <option v-for="m in months" :key="m.number" :value="m.number">
            {{ m.long }}
          </option>
        </select>
        <p class="muted small">{{ $t('settings.seasonStartHelp') }}</p>
        <span class="label">{{ $t('settings.weightUnit') }}</span>
        <div class="chips">
          <button
            v-for="unit in ['kg', 'lb'] as const"
            :key="unit"
            type="button"
            class="chip"
            :class="[{ selected: (settings.weightUnit ?? 'kg') === unit }]"
            @click="repo.updateSettings({ weightUnit: unit })"
          >
            {{ $t(unit === 'kg' ? 'settings.weightKg' : 'settings.weightLb') }}
          </button>
        </div>
        <p class="muted small">{{ $t('settings.weightHelp') }}</p>
      </section>

      <div v-if="ARCHIVE_SECTIONS.includes(section as SectionKey)" class="row-end">
        <ToggleSwitch v-model="showArchived" :label="$t('settings.showArchived')" />
      </div>

      <template v-if="section === 'fields' && reorderingFields">
        <p class="section-help">{{ $t('settings.changeOrderHelp') }}</p>
        <ol class="list order-list">
          <li
            v-for="(f, index) in fieldsToOrder"
            :key="f.id"
            class="order-row"
            :class="{ moved: movedFieldId === f.id }"
          >
            <span class="order-number" aria-hidden="true">{{ index + 1 }}</span>
            <span class="order-name">
              <b>{{ f.name }}</b>
              <small v-if="f.trees">{{
                $t('settings.summary.trees', { count: f.trees })
              }}</small>
            </span>
            <button
              type="button"
              class="order-arrow"
              :disabled="index === 0"
              :aria-label="$t('settings.moveUp', { name: f.name })"
              @click="moveField(index, -1)"
            >
              <AppIcon name="chevronUp" :size="22" />
            </button>
            <button
              type="button"
              class="order-arrow"
              :disabled="index === fieldsToOrder.length - 1"
              :aria-label="$t('settings.moveDown', { name: f.name })"
              @click="moveField(index, 1)"
            >
              <AppIcon name="chevronDown" :size="22" />
            </button>
          </li>
        </ol>
        <button type="button" class="btn primary big wide" @click="reorderingFields = false">
          {{ $t('settings.orderDone') }}
        </button>
      </template>

      <template v-if="section === 'fields' && !reorderingFields">
        <p class="section-help">{{ $t('settings.fieldOrderHelp') }}</p>
        <section class="card">
          <ToggleSwitch
            :model-value="!!settings.learnedFieldOrder"
            :label="$t('settings.learnedOrder')"
            :help="$t('settings.learnedOrderHelp')"
            @update:model-value="(v) => repo.updateSettings({ learnedFieldOrder: v })"
          />
          <p v-if="settings.learnedFieldOrder" class="hint">
            {{
              yearsToLearnFrom
                ? $t('settings.learnedFrom', { count: yearsToLearnFrom })
                : $t('settings.learnedNothingYet')
            }}
          </p>
        </section>
        <div class="row-end">
          <ToggleSwitch v-model="showArchived" :label="$t('settings.showArchived')" />
        </div>
      </template>

      <section v-if="section === 'fields' && !reorderingFields" id="fields" class="card">
        <ul class="list">
          <li
            v-for="f in fieldList"
            :key="f.id"
            class="field-row"
            :class="[{ off: f.archived }]"
          >
            <SettingInput
              class="input"
              :aria-label="$t('common.name')"
              :value="f.name"
              @blur="
                (e) => val(e).trim() && repo.update('fields', f.id, { name: val(e).trim() })
              "
            />
            <SettingInput
              class="input small"
              inputmode="numeric"
              :aria-label="$t('common.trees')"
              :placeholder="$t('common.trees')"
              :value="f.trees || ''"
              @blur="
                (e) =>
                  repo.update('fields', f.id, {
                    trees: Math.round(parseDecimal(val(e)) ?? 0),
                  })
              "
            />
            <button
              type="button"
              class="btn ghost small archive-btn"
              :aria-label="f.archived ? $t('common.unarchive') : $t('common.archive')"
              @click="repo.update('fields', f.id, { archived: !f.archived })"
            >
              <AppIcon :name="f.archived ? 'restore' : 'archive'" :size="20" />
              <span class="wide-only">{{
                f.archived ? $t('common.unarchive') : $t('common.archive')
              }}</span>
            </button>
          </li>
          <li class="field-row">
            <input
              v-model="newField.name"
              class="input"
              :placeholder="$t('setup.fieldName')"
              :aria-label="$t('setup.fieldName')"
              @keydown.enter="addField"
            />
            <input
              v-model="newField.trees"
              class="input small"
              inputmode="numeric"
              :placeholder="$t('common.trees')"
              :aria-label="$t('common.trees')"
              @keydown.enter="addField"
            />
            <button type="button" class="btn small" @click="addField">
              {{ $t('common.add') }}
            </button>
          </li>
        </ul>
        <button
          v-if="fieldsToOrder.length > 1"
          type="button"
          class="btn wide"
          @click="reorderingFields = true"
        >
          <AppIcon name="reorder" :size="18" /> {{ $t('settings.changeOrder') }}
        </button>
      </section>

      <section v-if="section === 'units'" class="card">
        <p class="muted small">{{ $t('setup.unitsHelp') }}</p>
        <ul class="list">
          <li
            v-for="u in unitList"
            :key="u.id"
            class="unit-row"
            :class="[{ off: u.archived }]"
          >
            <SettingInput
              class="input"
              :aria-label="$t('common.name')"
              :value="u.name"
              @blur="(e) => renameUnit(u.id, val(e))"
            />
            <small v-if="pairs.has(u.id)" class="muted learned">
              {{ $t('settings.halfOfHelp', { unit: unitById(u.halfOf)?.name }) }}
            </small>
            <SettingInput
              v-else
              class="input small"
              inputmode="decimal"
              :placeholder="$t('setup.approxKg')"
              :aria-label="$t('setup.approxKg')"
              :value="
                u.approxKg == null ? '' : formatNumber(showKg(u.approxKg), formatLocale, 2)
              "
              @blur="
                (e) =>
                  repo.update('units', u.id, {
                    approxKg: typedKg(val(e)),
                  })
              "
            />
            <small
              v-if="!pairs.has(u.id) && weights[u.id]?.source === 'learned'"
              class="muted learned"
            >
              {{
                $t('settings.learnedWeight', {
                  kg: formatNumber(showKg(weights[u.id].kg), formatLocale, 1),
                  count: weights[u.id].batches,
                })
              }}
            </small>
            <label class="radio">
              <input
                type="radio"
                name="s-default-unit"
                :checked="u.isDefault"
                @change="repo.setDefaultUnit(u.id)"
              />
              <span>{{ $t('setup.default') }}</span>
            </label>
            <button
              v-if="!unitsInUse.has(u.id) && !u.isDefault"
              type="button"
              class="btn ghost small archive-btn"
              :aria-label="$t('settings.deleteUnit', { name: u.name })"
              @click="deleteUnit(u.id, u.name)"
            >
              <AppIcon name="trash" :size="20" />
              <span class="wide-only">{{ $t('common.delete') }}</span>
            </button>
            <button
              v-else
              type="button"
              class="btn ghost small archive-btn"
              :disabled="u.isDefault && !u.archived"
              :aria-label="u.archived ? $t('common.unarchive') : $t('common.archive')"
              @click="repo.update('units', u.id, { archived: !u.archived })"
            >
              <AppIcon :name="u.archived ? 'restore' : 'archive'" :size="20" />
              <span class="wide-only">{{
                u.archived ? $t('common.unarchive') : $t('common.archive')
              }}</span>
            </button>
            <button
              v-if="!u.halfOf && !halfOfOpen.has(u.id) && canBeHalf(u.id)"
              type="button"
              class="btn ghost small half-of-open"
              @click="halfOfOpen.add(u.id)"
            >
              {{ $t('settings.isHalfOf') }}
            </button>
            <label v-else-if="canBeHalf(u.id)" class="half-of">
              <span>{{ $t('settings.halfOf') }}</span>
              <select
                class="input small"
                :value="u.halfOf ?? ''"
                @change="(e) => linkHalf(u.id, (e.target as HTMLSelectElement).value)"
              >
                <option value="">{{ $t('settings.halfOfNone') }}</option>
                <option v-for="full in halfOfChoices(u.id)" :key="full.id" :value="full.id">
                  {{ full.name }}
                </option>
              </select>
            </label>
          </li>
        </ul>
        <div v-if="halfToLink" class="notice half-link">
          <p>
            <strong>{{
              $t('settings.linkHalfQuestion', {
                half: halfToLink.half.name,
                full: halfToLink.full.name,
              })
            }}</strong>
            {{ $t('settings.linkHalfHelp') }}
          </p>
          <button
            type="button"
            class="btn small"
            @click="linkHalf(halfToLink.half.id, halfToLink.full.id)"
          >
            {{ $t('settings.linkHalf') }}
          </button>
        </div>
        <div class="inline-add">
          <input
            v-model="newUnit"
            class="input"
            :placeholder="$t('setup.unitName')"
            :aria-label="$t('setup.unitName')"
            @keydown.enter="addUnit"
          />
          <button type="button" class="btn small" @click="addUnit">
            {{ $t('common.add') }}
          </button>
        </div>
        <template v-if="unitSuggestions.length">
          <span class="label">{{ $t('settings.unitSuggestions') }}</span>
          <div class="chips">
            <button
              v-for="name in unitSuggestions"
              :key="name"
              type="button"
              class="chip"
              @click="addPresetUnit(name)"
            >
              + {{ name }}
            </button>
          </div>
        </template>
      </section>

      <section v-if="section === 'oil'" id="oil" class="card">
        <ToggleSwitch
          :model-value="settings.homeOilNet === true"
          :label="$t('settings.homeOilNet')"
          :help="$t('settings.homeOilNetHelp')"
          @update:model-value="(v) => repo.updateSettings({ homeOilNet: v })"
        />

        <span class="label">{{ $t('settings.mills') }}</span>
        <ul class="list">
          <li
            v-for="m in millList"
            :key="m.id"
            class="field-row"
            :class="[{ off: m.archived }]"
          >
            <SettingInput
              class="input"
              :aria-label="$t('common.name')"
              :value="m.name"
              @blur="
                (e) => val(e).trim() && repo.update('mills', m.id, { name: val(e).trim() })
              "
            />
            <button
              type="button"
              class="btn ghost small archive-btn"
              :aria-label="m.archived ? $t('common.unarchive') : $t('common.archive')"
              @click="repo.update('mills', m.id, { archived: !m.archived })"
            >
              <AppIcon :name="m.archived ? 'restore' : 'archive'" :size="20" />
              <span class="wide-only">{{
                m.archived ? $t('common.unarchive') : $t('common.archive')
              }}</span>
            </button>
          </li>
        </ul>
        <div class="inline-add">
          <input
            v-model="newMill"
            class="input"
            :placeholder="$t('extraction.newMillName')"
            :aria-label="$t('extraction.newMillName')"
            @keydown.enter="addMill"
          />
          <button type="button" class="btn small" @click="addMill">
            {{ $t('common.add') }}
          </button>
        </div>

        <span class="label">{{ $t('settings.chargeTypes') }}</span>
        <ul class="list">
          <li
            v-for="c in chargeList"
            :key="c.id"
            class="field-row"
            :class="[{ off: c.archived }]"
          >
            <SettingInput
              :key="`${c.id}-${locale}`"
              class="input"
              :aria-label="$t('common.name')"
              :value="chargeName($t, c)"
              @blur="(e) => renameBuiltin('chargeTypes', c.id, chargeName($t, c), e)"
            />
            <SettingInput
              class="input small"
              inputmode="decimal"
              :aria-label="$t('settings.defaultPercent')"
              :placeholder="$t('settings.defaultPercent')"
              :value="c.defaultPercent ?? ''"
              @blur="
                (e) =>
                  repo.update('chargeTypes', c.id, {
                    defaultPercent: parseDecimal(val(e)) ?? undefined,
                  })
              "
            />
            <span class="muted">%</span>
            <button
              type="button"
              class="btn ghost small archive-btn"
              :aria-label="c.archived ? $t('common.unarchive') : $t('common.archive')"
              @click="repo.update('chargeTypes', c.id, { archived: !c.archived })"
            >
              <AppIcon :name="c.archived ? 'restore' : 'archive'" :size="20" />
              <span class="wide-only">{{
                c.archived ? $t('common.unarchive') : $t('common.archive')
              }}</span>
            </button>
          </li>
        </ul>
        <div class="inline-add">
          <input
            v-model="newChargeName"
            class="input"
            :placeholder="$t('extraction.newChargeName')"
            :aria-label="$t('extraction.newChargeName')"
            @keydown.enter="addChargeType"
          />
          <button type="button" class="btn small" @click="addChargeType">
            {{ $t('common.add') }}
          </button>
        </div>

        <span class="label">{{ $t('settings.locations') }}</span>
        <ul class="list">
          <li
            v-for="l in locationList"
            :key="l.id"
            class="field-row"
            :class="[{ off: l.archived }]"
          >
            <SettingInput
              :key="`${l.id}-${locale}`"
              class="input"
              :aria-label="$t('common.name')"
              :value="locationName($t, l)"
              @blur="(e) => renameBuiltin('locations', l.id, locationName($t, l), e)"
            />
            <button
              type="button"
              class="btn ghost small archive-btn"
              :aria-label="l.archived ? $t('common.unarchive') : $t('common.archive')"
              @click="repo.update('locations', l.id, { archived: !l.archived })"
            >
              <AppIcon :name="l.archived ? 'restore' : 'archive'" :size="20" />
              <span class="wide-only">{{
                l.archived ? $t('common.unarchive') : $t('common.archive')
              }}</span>
            </button>
          </li>
        </ul>
        <div class="inline-add">
          <input
            v-model="newLocation"
            class="input"
            :placeholder="$t('settings.addLocation')"
            :aria-label="$t('settings.addLocation')"
            @keydown.enter="addLocation"
          />
          <button type="button" class="btn small" @click="addLocation">
            {{ $t('common.add') }}
          </button>
        </div>
      </section>

      <section v-if="section === 'money'" id="money" class="card">
        <label class="label" for="s-currency">{{ $t('settings.currency') }}</label>
        <select
          id="s-currency"
          class="input select"
          :value="settings.currency ?? 'EUR'"
          @change="(e) => repo.updateSettings({ currency: val(e) })"
        >
          <option v-for="c in currencies" :key="c.code" :value="c.code">
            {{ c.label }}
          </option>
        </select>
        <p class="muted small">{{ $t('settings.currencyHelp') }}</p>
        <label class="label" for="s-tax">{{ $t('settings.taxPercent') }}</label>
        <SettingInput
          id="s-tax"
          class="input small"
          inputmode="decimal"
          :value="settings.taxPercent ?? ''"
          placeholder="%"
          @blur="(e) => repo.updateSettings({ taxPercent: parseDecimal(val(e)) ?? undefined })"
        />
        <template v-for="kind in ['expense', 'income'] as const" :key="kind">
          <span class="label">{{
            kind === 'expense'
              ? $t('settings.expenseCategories')
              : $t('settings.incomeCategories')
          }}</span>
          <ul class="list">
            <li
              v-for="c in categoryList(kind)"
              :key="c.id"
              class="field-row"
              :class="[{ off: c.archived }]"
            >
              <SettingInput
                :key="`${c.id}-${locale}`"
                class="input"
                :aria-label="$t('common.name')"
                :value="categoryName($t, c)"
                @blur="(e) => renameBuiltin('categories', c.id, categoryName($t, c), e)"
              />
              <button
                type="button"
                class="btn ghost small archive-btn"
                :aria-label="c.archived ? $t('common.unarchive') : $t('common.archive')"
                @click="repo.update('categories', c.id, { archived: !c.archived })"
              >
                <AppIcon :name="c.archived ? 'restore' : 'archive'" :size="20" />
                <span class="wide-only">{{
                  c.archived ? $t('common.unarchive') : $t('common.archive')
                }}</span>
              </button>
            </li>
          </ul>
          <div class="inline-add">
            <input
              v-model="newCategory[kind]"
              class="input"
              :placeholder="$t('settings.addCategory')"
              :aria-label="$t('settings.addCategory')"
              @keydown.enter="addCategory(kind)"
            />
            <button type="button" class="btn small" @click="addCategory(kind)">
              {{ $t('common.add') }}
            </button>
          </div>
        </template>
      </section>

      <section v-if="section === 'tasks'" class="card">
        <h2>{{ $t('settings.modules') }}</h2>
        <ToggleSwitch
          :model-value="settings.labourEnabled"
          :label="$t('settings.labour')"
          :help="$t('settings.labourHelp')"
          @update:model-value="(v) => repo.updateSettings({ labourEnabled: v })"
        />
      </section>

      <section v-if="section === 'tasks'" class="card">
        <ul class="list task-types">
          <li
            v-for="x in typeList"
            :key="x.id"
            class="tt"
            :class="[{ off: x.archived }]"
            :style="{ '--c': x.color }"
          >
            <div class="tt-head">
              <span class="tt-icon"><TaskIcon :icon="x.icon" :size="24" /></span>
              <SettingInput
                :key="`${x.id}-${locale}`"
                class="input"
                :aria-label="$t('common.name')"
                :value="taskName($t, x)"
                @blur="(e) => renameType(x, e)"
              />
              <button
                type="button"
                class="btn ghost small archive-btn"
                :aria-label="x.archived ? $t('common.unarchive') : $t('common.archive')"
                @click="repo.update('taskTypes', x.id, { archived: !x.archived })"
              >
                <AppIcon :name="x.archived ? 'restore' : 'archive'" :size="20" />
                <span class="wide-only">{{
                  x.archived ? $t('common.unarchive') : $t('common.archive')
                }}</span>
              </button>
            </div>
            <div class="icon-choices" role="radiogroup" :aria-label="$t('settings.icon')">
              <button
                v-for="i in TASK_ICONS"
                :key="i"
                type="button"
                role="radio"
                :aria-checked="x.icon === i"
                :aria-label="$t(`taskIcon.${taskIconName(i)?.split(':')[1]}`)"
                class="icon-choice"
                :class="[{ selected: x.icon === i }]"
                @click="repo.update('taskTypes', x.id, { icon: i })"
              >
                <TaskIcon :icon="i" :size="22" />
              </button>
            </div>
            <div class="swatches" role="radiogroup" :aria-label="$t('settings.color')">
              <button
                v-for="c in TASK_COLORS"
                :key="c"
                type="button"
                role="radio"
                :aria-checked="x.color === c"
                :aria-label="c"
                class="swatch"
                :class="[{ selected: x.color === c }]"
                :style="{ backgroundColor: c }"
                @click="repo.update('taskTypes', x.id, { color: c })"
              ></button>
            </div>
            <select
              v-if="!x.builtin"
              class="input select"
              :value="x.inputKind"
              @change="(e) => repo.update('taskTypes', x.id, { inputKind: val(e) as InputKind })"
            >
              <option v-for="k in kinds" :key="k" :value="k">
                {{ $t(`inputKind.${k}`) }}
              </option>
            </select>
            <span class="label small">{{ $t('settings.activeMonths') }}</span>
            <div class="months">
              <button
                v-for="m in months"
                :key="m.number"
                type="button"
                :aria-pressed="x.activeMonths.includes(m.number)"
                class="month"
                :class="[{ on: x.activeMonths.includes(m.number) }]"
                @click="toggleMonth(x, m.number)"
              >
                {{ m.short }}
              </button>
            </div>
          </li>
        </ul>
        <button type="button" class="btn small" @click="addTaskType">
          + {{ $t('settings.addTaskType') }}
        </button>
      </section>
    </fieldset>

    <section v-if="section === 'file' && isAdmin" class="card">
      <p class="muted small">
        {{
          $t(account.mode === 'server' ? 'settings.storageNoteServer' : 'settings.storageNote')
        }}
      </p>
      <p v-if="account.mode !== 'server'" class="hint">
        {{
          lastExportText
            ? $t('settings.fileLastSaved', { date: lastExportText })
            : $t('settings.fileNeverSaved')
        }}
      </p>
      <div class="actions wrap">
        <button type="button" class="btn" @click="exportData">
          {{ $t('settings.export') }}
        </button>
        <label class="btn ghost file-btn">
          {{ $t('settings.import') }}
          <input type="file" accept="application/json" @change="importData" />
        </label>
      </div>
    </section>

    <template
      v-if="section === 'server' && account.mode === 'server' && account.user?.isOwner"
    >
      <UpdateNotice compact />
      <ServerAccountsCard />
      <ServerBackupsCard />
    </template>

    <template v-if="section === 'about'">
      <section class="about card">
        <AppLogo size="large" />
        <p class="about-line">{{ $t('brand.line') }}</p>
        <p class="muted small">{{ $t('settings.about') }}</p>
        <p class="muted small">{{ $t('settings.version', { version }) }}</p>
        <a class="site-link" :href="SITE_URL" target="_blank" rel="noopener">mazono.cc</a>
      </section>
      <section class="card">
        <h2>{{ $t('settings.licenceTitle') }}</h2>
        <p class="plain-text">{{ $t('settings.licenceText') }}</p>
        <div class="link-row">
          <a :href="`${REPO_URL}/blob/main/LICENSE`" target="_blank" rel="noopener">{{
            $t('settings.licenceRead')
          }}</a>
          <a :href="REPO_URL" target="_blank" rel="noopener">{{
            $t('settings.sourceCode')
          }}</a>
        </div>
      </section>
      <section class="card">
        <h2>{{ $t('settings.trademarkTitle') }}</h2>
        <p class="plain-text">{{ $t('settings.trademarkText') }}</p>
        <div class="link-row">
          <a :href="`${REPO_URL}/blob/main/TRADEMARKS.md`" target="_blank" rel="noopener">{{
            $t('settings.trademarkLink')
          }}</a>
        </div>
      </section>
      <OpenSourceCard />
    </template>

    <AppModal
      v-if="pendingImport"
      :title="$t('settings.import')"
      @close="pendingImport = null"
    >
      <p>{{ $t('settings.importConfirm') }}</p>
      <div class="actions">
        <button type="button" class="btn ghost" @click="pendingImport = null">
          {{ $t('common.cancel') }}
        </button>
        <button type="button" class="btn primary" @click="confirmImport">
          {{ $t('settings.import') }}
        </button>
      </div>
    </AppModal>
  </main>
</template>
