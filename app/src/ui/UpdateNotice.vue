<script setup lang="ts">
import { computed, ref } from 'vue'
import { account } from '../sync/account'
import AppIcon from './AppIcon.vue'

const { compact = false } = defineProps<{
  /** On Settings: always shown while there is an update, without "Not now". */
  compact?: boolean
}>()
/**
 * For the installation owner, when the server found a newer Mazono release: what changed and
 * how to update (two commands where Mazono is installed). Dismissed, it stays away until the
 * next release.
 */
const DISMISSED_KEY = 'mazono.updateDismissed'
const HOW_TO_UPDATE = 'https://github.com/amaninakis/mazono#updating'
const COMMAND = 'docker compose pull && docker compose up -d'
const APP_VERSION_SHOWN = APP_VERSION

function dismissedVersion(): string | undefined {
  try {
    return localStorage.getItem(DISMISSED_KEY) ?? undefined
  } catch {
    return undefined
  }
}

const dismissed = ref(dismissedVersion())
const copied = ref(false)

const update = computed(() =>
  account.mode === 'server' && account.user?.isOwner ? account.update : undefined,
)
const shown = computed(
  () => update.value && (compact || dismissed.value !== update.value.version),
)

function dismiss() {
  dismissed.value = update.value?.version

  try {
    localStorage.setItem(DISMISSED_KEY, dismissed.value ?? '')
  } catch {
    // Private browsing: it shows again next time, nothing worse.
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(COMMAND)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    // No clipboard (plain http): the command is there to type.
  }
}
</script>

<template>
  <section v-if="shown && update" class="card update-notice" role="status">
    <div class="update-notice-head">
      <AppIcon name="download" :size="20" class="update-notice-icon" />
      <strong>{{ $t('update.title', { version: update.version }) }}</strong>
    </div>
    <p class="muted">{{ $t('update.text', { current: APP_VERSION_SHOWN }) }}</p>
    <div class="update-command">
      <code dir="ltr">{{ COMMAND }}</code>
      <button type="button" class="btn ghost small" @click="copy">
        {{ copied ? $t('update.copied') : $t('update.copy') }}
      </button>
    </div>
    <div class="actions wrap">
      <a class="btn ghost small" :href="update.url" target="_blank" rel="noopener">
        {{ $t('update.whatsNew') }}
      </a>
      <a class="btn ghost small" :href="HOW_TO_UPDATE" target="_blank" rel="noopener">
        {{ $t('update.howTo') }}
      </a>
      <button v-if="!compact" type="button" class="btn ghost small" @click="dismiss">
        {{ $t('update.notNow') }}
      </button>
    </div>
  </section>
</template>
