<script setup lang="ts">
import type { Language, WeightUnit, YieldFormat } from '../core/types'
import { useTranslation } from 'i18next-vue'
import { computed, ref, watch } from 'vue'
import { currencyOptions } from '../core/currency'
import { UNIT_PRESETS } from '../core/defaults'
import { guessCurrency } from '../core/locale'
import { parseDecimal } from '../core/progress'
import { greekPractice, regionDefaults } from '../core/regionDefaults'
import { guessWeightUnit, roundKg, savedWeight } from '../core/weight'
import { guessYieldFormat } from '../core/yieldGuess'
import { createFarm, importFarm } from '../db/repo'
import { chooseLanguage, LANGUAGES, weightPref } from '../i18n'
import { myName, setMyName } from '../sync/account'
import AppLogo from '../ui/AppLogo.vue'
import { setTheme, THEME_CHOICES, themeChoice } from '../ui/theme'

interface UnitDraft {
  key: string
  name: string
  selected: boolean
  approxKg: string
}
interface FieldDraft {
  name: string
  trees: string
}

const { t: translate, i18next } = useTranslation()
const step = ref(0)
const yourName = ref(myName.value)
const lang = ref<Language>(i18next.language as Language)
const farmName = ref('')
const currency = ref(
  guessCurrency(
    lang.value,
    typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [],
    new Intl.DateTimeFormat().resolvedOptions().timeZone,
  ),
)
const currencies = computed(() => currencyOptions(lang.value, currency.value))
const weightUnit = ref<WeightUnit>(
  guessWeightUnit(
    typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [],
    new Intl.DateTimeFormat().resolvedOptions().timeZone,
  ),
)
// The way mills around the grower give the yield (core/yieldGuess.ts); each person can change it.
const yieldFormat = ref<YieldFormat>(
  guessYieldFormat(
    lang.value,
    typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [],
    new Intl.DateTimeFormat().resolvedOptions().timeZone,
  ),
)
// Texts in setup ("≈ kg") follow the choice straight away.
watch(weightUnit, (unit) => (weightPref.value = unit), { immediate: true })
const units = ref<UnitDraft[]>(
  UNIT_PRESETS.map((preset, i) => ({
    key: preset.key,
    name: '',
    selected: i === 0,
    approxKg: '',
  })),
)
const defaultKey = ref('sack')
const customUnit = ref('')
const fields = ref<FieldDraft[]>([{ name: '', trees: '' }])
const error = ref('')
const busy = ref(false)
/** Offline mode and installing need https (or localhost). */
const insecure = typeof window !== 'undefined' && !window.isSecureContext

/** A weight typed in the unit chosen, in kilos. */
function typedKg(text: string) {
  const value = parseDecimal(text)
  return value == null ? undefined : roundKg(savedWeight(value, weightUnit.value))
}

function unitLabel(draft: UnitDraft) {
  return draft.name || translate(`unitPreset.${draft.key}`)
}
const selected = computed(() => units.value.filter((draft) => draft.selected))

function chooseLang(language: Language) {
  lang.value = language
  chooseLanguage(language)
}

function toggleUnit(draft: UnitDraft) {
  draft.selected = !draft.selected
  error.value = ''
}

function addCustomUnit() {
  const name = customUnit.value.trim()
  if (!name) {
    return
  }
  units.value.push({ key: `custom-${Date.now()}`, name, selected: true, approxKg: '' })
  customUnit.value = ''
}

function nextFromUnits() {
  if (!selected.value.length) {
    error.value = translate('setup.unitsRequired')
    return
  }
  if (!selected.value.some((draft) => draft.key === defaultKey.value)) {
    defaultKey.value = selected.value[0].key
  }
  step.value = 2
}

async function finish() {
  busy.value = true
  error.value = ''

  try {
    await saveSetup()
  } catch (caught) {
    console.error(caught)
    error.value = translate('setup.saveFailed')
  } finally {
    busy.value = false
  }
}

async function saveSetup() {
  const repo = await createFarm(
    farmName.value.trim() || translate('setup.farmNamePlaceholder'),
    lang.value,
    undefined,
    regionDefaults(
      greekPractice(
        lang.value,
        typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [],
        new Intl.DateTimeFormat().resolvedOptions().timeZone,
      ),
    ),
  )
  const def = selected.value.some((draft) => draft.key === defaultKey.value)
    ? defaultKey.value
    : selected.value[0].key

  const created = new Map<string, string>()
  for (const draft of selected.value) {
    const unit = await repo.addUnit({
      name: unitLabel(draft),
      pluralName: draft.name ? undefined : translate(`unitPresetPlural.${draft.key}`),
      approxKg: typedKg(draft.approxKg),
      // The half sack counts as half of the sack (core/unitFamilies.ts).
      halfOf: draft.key === 'halfSack' ? created.get('sack') : undefined,
      isDefault: draft.key === def,
      archived: false,
    })
    created.set(draft.key, unit.id)
  }
  let order = 0
  for (const draft of fields.value) {
    if (!draft.name.trim()) {
      continue
    }
    await repo.addField({
      name: draft.name.trim(),
      trees: Math.round(parseDecimal(draft.trees) ?? 0),
      archived: false,
      order: order++,
    })
  }
  await repo.updateSettings({
    currency: currency.value,
    weightUnit: weightUnit.value,
    yieldFormat: yieldFormat.value,
    setupDone: true,
  })
  // Only for the greeting: a server that cannot be reached must not stop the setup.
  await setMyName(yourName.value).catch(() => undefined)
}

async function restore(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) {
    return
  }

  try {
    await importFarm(JSON.parse(await file.text()))
  } catch {
    error.value = translate('settings.importFailed')
  }
}
</script>

<template>
  <main class="setup">
    <div class="setup-progress" aria-hidden="true">
      <span v-for="s in [0, 1, 2]" :key="s" :class="{ on: s <= step }"></span>
    </div>

    <section v-if="step === 0">
      <AppLogo size="large" class="welcome-logo" />
      <h1>{{ $t('setup.welcome') }}</h1>
      <p class="tagline">{{ $t('setup.tagline') }}</p>
      <p class="muted">{{ $t('setup.intro') }}</p>
      <label class="label">{{ $t('setup.language') }}</label>
      <div class="chips">
        <button
          v-for="l in LANGUAGES"
          :key="l.code"
          type="button"
          class="chip"
          :class="[{ selected: lang === l.code }]"
          @click="chooseLang(l.code)"
        >
          {{ l.label }}
        </button>
      </div>
      <label class="label" for="setup-currency">{{ $t('setup.currency') }}</label>
      <select id="setup-currency" v-model="currency" class="input select">
        <option v-for="c in currencies" :key="c.code" :value="c.code">{{ c.label }}</option>
      </select>
      <span class="label">{{ $t('setup.weightUnit') }}</span>
      <div class="chips">
        <button
          v-for="unit in ['kg', 'lb'] as const"
          :key="unit"
          type="button"
          class="chip"
          :class="[{ selected: weightUnit === unit }]"
          @click="weightUnit = unit"
        >
          {{ $t(unit === 'kg' ? 'setup.weightKg' : 'setup.weightLb') }}
        </button>
      </div>
      <span class="label">{{ $t('settings.yieldFormat') }}</span>
      <div class="chips" role="radiogroup" :aria-label="$t('settings.yieldFormat')">
        <button
          v-for="format in ['ratio', 'percent'] as const"
          :key="format"
          type="button"
          role="radio"
          class="chip"
          :class="[{ selected: yieldFormat === format }]"
          :aria-checked="yieldFormat === format"
          @click="yieldFormat = format"
        >
          {{ $t(format === 'ratio' ? 'settings.yieldRatio' : 'settings.yieldPercent') }}
        </button>
      </div>
      <p class="hint">{{ $t('setup.yieldHelp') }}</p>
      <span class="label">{{ $t('settings.theme') }}</span>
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
      <label class="label" for="your-name">{{ $t('setup.yourName') }}</label>
      <input
        id="your-name"
        v-model="yourName"
        class="input"
        autocomplete="given-name"
        maxlength="60"
        :placeholder="$t('setup.yourNamePlaceholder')"
      />
      <label class="label" for="farm-name">{{ $t('setup.farmName') }}</label>
      <input
        id="farm-name"
        v-model="farmName"
        class="input"
        :placeholder="$t('setup.farmNamePlaceholder')"
        :aria-label="$t('setup.farmNamePlaceholder')"
      />
      <div class="actions">
        <label class="btn ghost file-btn">
          {{ $t('setup.restore') }}
          <input type="file" accept="application/json" @change="restore" />
        </label>
        <button type="button" class="btn primary" @click="step = 1">
          {{ $t('common.next') }}
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <p v-if="insecure" class="notice">{{ $t('setup.notSecure') }}</p>
    </section>

    <section v-else-if="step === 1">
      <h1>{{ $t('setup.unitsTitle') }}</h1>
      <p class="muted">{{ $t('setup.unitsHelp') }}</p>
      <ul class="list">
        <li v-for="u in units" :key="u.key" class="unit-row" :class="[{ off: !u.selected }]">
          <label class="check">
            <input type="checkbox" :checked="u.selected" @change="toggleUnit(u)" />
            <span>{{ unitLabel(u) }}</span>
          </label>
          <template v-if="u.selected">
            <input
              v-model="u.approxKg"
              class="input small"
              inputmode="decimal"
              :placeholder="$t('setup.approxKg')"
              :aria-label="`${unitLabel(u)} ${$t('setup.approxKg')}`"
            />
            <label class="radio">
              <input v-model="defaultKey" type="radio" name="default-unit" :value="u.key" />
              <span>{{ $t('setup.default') }}</span>
            </label>
          </template>
          <small v-if="u.key === 'halfSack'" class="muted unit-hint">
            {{ $t('setup.halfSackHint') }}
          </small>
        </li>
      </ul>
      <div class="inline-add">
        <input
          v-model="customUnit"
          class="input"
          :placeholder="$t('setup.unitName')"
          :aria-label="$t('setup.unitName')"
          @keydown.enter="addCustomUnit"
        />
        <button type="button" class="btn" @click="addCustomUnit">
          {{ $t('common.add') }}
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <div class="actions">
        <button type="button" class="btn ghost" @click="step = 0">
          {{ $t('common.back') }}
        </button>
        <button type="button" class="btn primary" @click="nextFromUnits">
          {{ $t('common.next') }}
        </button>
      </div>
    </section>

    <section v-else>
      <h1>{{ $t('setup.fieldsTitle') }}</h1>
      <p class="muted">{{ $t('setup.fieldsOrder') }}</p>
      <p class="muted">{{ $t('setup.fieldsHelp') }}</p>
      <ul class="list">
        <li v-for="(f, i) in fields" :key="i" class="field-row">
          <input
            v-model="f.name"
            class="input"
            :placeholder="$t('setup.fieldName')"
            :aria-label="$t('setup.fieldName')"
          />
          <input
            v-model="f.trees"
            class="input small"
            inputmode="numeric"
            :placeholder="$t('common.trees')"
            :aria-label="$t('common.trees')"
          />
        </li>
      </ul>
      <button type="button" class="btn" @click="fields.push({ name: '', trees: '' })">
        + {{ $t('setup.addField') }}
      </button>
      <div class="actions">
        <button type="button" class="btn ghost" @click="step = 1">
          {{ $t('common.back') }}
        </button>
        <button type="button" class="btn primary" :disabled="busy" @click="finish">
          {{ $t('setup.finish') }}
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
    </section>
  </main>
</template>
