<script setup lang="ts">
import type { ServerBackup } from '../core/syncFormat'
import { useTranslation } from 'i18next-vue'
import { computed, onMounted, ref } from 'vue'
import { dateLocale } from '../i18n'
import {
  ApiError,
  backupDownloadUrl,
  listBackups,
  restoreBackupFile,
  restoreServerBackup,
} from '../sync/api'
import AppModal from './AppModal.vue'

/**
 * Settings → Data, installation owner: the server's backups. Download one (or a copy made
 * now) to keep it somewhere else, or put the whole server back to one, from the list or from
 * a file. A restore replaces every grove and account, so it asks to type a word first, and
 * the server keeps a copy of how things were.
 */
const { t: translate } = useTranslation()
const backups = ref<ServerBackup[]>([])
const error = ref('')
/** What is about to be restored: one of the server's backups, or a file from this device. */
const restoring = ref<{ name: string; label: string; file?: File } | null>(null)
const typed = ref('')
const busy = ref(false)

async function load() {
  try {
    backups.value = await listBackups()
  } catch {
    error.value = translate('account.errorOffline')
  }
}
onMounted(load)

function when(time: number) {
  return new Intl.DateTimeFormat(dateLocale.value, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(time))
}

function size(bytes: number) {
  const megabytes = bytes / 1024 ** 2

  return megabytes < 1
    ? translate('serverBackups.sizeKb', { size: Math.max(1, Math.round(bytes / 1024)) })
    : translate('serverBackups.sizeMb', { size: megabytes.toFixed(1) })
}

/** The copy kept before an earlier restore is named so, to tell it apart. */
function label(backup: ServerBackup) {
  return backup.name.includes('before-restore')
    ? translate('serverBackups.beforeRestore', { date: when(backup.at) })
    : when(backup.at)
}

function askRestore(backup: ServerBackup) {
  typed.value = ''
  error.value = ''
  restoring.value = { name: backup.name, label: label(backup) }
}

function pickFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) {
    typed.value = ''
    error.value = ''
    restoring.value = { name: file.name, label: file.name, file }
  }
}

const word = computed(() => translate('serverBackups.confirmWord'))
const confirmed = computed(
  () => typed.value.trim().toLocaleLowerCase() === word.value.toLocaleLowerCase(),
)

const ERRORS: Record<string, string> = {
  'not-a-backup': 'serverBackups.errorNotBackup',
  'no-owner': 'serverBackups.errorNoOwner',
}

async function restore() {
  if (!restoring.value || !confirmed.value) {
    return
  }
  busy.value = true
  error.value = ''

  try {
    await (restoring.value.file
      ? restoreBackupFile(restoring.value.file)
      : restoreServerBackup(restoring.value.name))
    // Everyone, this device too, was signed out: sign in again to load the restored data.
    location.replace(import.meta.env.BASE_URL)
  } catch (caught) {
    error.value =
      caught instanceof ApiError
        ? translate(ERRORS[caught.code] ?? 'account.errorServer')
        : translate('account.errorOffline')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="card server-backups">
    <h2>{{ $t('serverBackups.title') }}</h2>
    <p class="hint">{{ $t('serverBackups.help') }}</p>
    <a class="btn" :href="backupDownloadUrl('now')" download>
      {{ $t('serverBackups.downloadNow') }}
    </a>
    <ul v-if="backups.length" class="device-list">
      <li v-for="backup in backups" :key="backup.name">
        <span class="device-name">
          <strong>{{ label(backup) }}</strong>
          <small class="muted">{{ size(backup.size) }}</small>
        </span>
        <a class="btn ghost small" :href="backupDownloadUrl(backup.name)" download>
          {{ $t('serverBackups.download') }}
        </a>
        <button type="button" class="btn ghost small danger" @click="askRestore(backup)">
          {{ $t('serverBackups.restore') }}
        </button>
      </li>
    </ul>
    <label class="btn ghost file-btn">
      {{ $t('serverBackups.restoreFile') }}
      <input type="file" accept=".db,application/octet-stream" @change="pickFile" />
    </label>
    <p v-if="error && !restoring" class="error" role="alert">{{ error }}</p>

    <AppModal
      v-if="restoring"
      :title="$t('serverBackups.confirmTitle')"
      @close="restoring = null"
    >
      <p>
        <strong>{{ $t('serverBackups.confirmWhat', { name: restoring.label }) }}</strong>
      </p>
      <ul class="restore-warnings">
        <li>{{ $t('serverBackups.warnAll') }}</li>
        <li>{{ $t('serverBackups.warnLost') }}</li>
        <li>{{ $t('serverBackups.warnSignOut') }}</li>
        <li>{{ $t('serverBackups.warnKept') }}</li>
      </ul>
      <label class="type-name" for="restore-word">
        {{ $t('serverBackups.typeWord', { word }) }}
      </label>
      <input
        id="restore-word"
        v-model="typed"
        class="input"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
      />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="actions">
        <button type="button" class="btn ghost" @click="restoring = null">
          {{ $t('common.cancel') }}
        </button>
        <button
          type="button"
          class="btn primary"
          :disabled="!confirmed || busy"
          @click="restore"
        >
          {{ busy ? $t('serverBackups.restoring') : $t('serverBackups.restore') }}
        </button>
      </div>
    </AppModal>
  </section>
</template>
