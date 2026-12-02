<script setup lang="ts">
import type { SecurityEvent, SecurityKind } from '../core/security'
import type { IconName } from './icons'
import { useTranslation } from 'i18next-vue'
import { onMounted, ref } from 'vue'
import { formatLocale } from '../i18n'
import { account } from '../sync/account'
import { ApiError, listSecurity, markSecuritySeen } from '../sync/api'
import AppIcon from './AppIcon.vue'

/**
 * Settings → Security (installation owner): new devices, password changes and resets,
 * accounts blocked after wrong passwords, failed backups, a disk filling up. Opening it marks
 * everything as seen, so the dot on Settings goes away; new ones stay marked on this visit.
 */
const { t: translate } = useTranslation()
const events = ref<SecurityEvent[]>([])
const loaded = ref(false)
const error = ref('')

const ICON: Record<SecurityKind, IconName> = {
  'new-device': 'device',
  'password-changed': 'lock',
  'password-reset': 'lock',
  'owner-reset': 'key',
  'blocked': 'alert',
  'backup-failed': 'alert',
  'disk-low': 'disk',
  'backup-restored': 'backup',
  'passkey-added': 'key',
  'passkey-removed': 'key',
}

async function load() {
  try {
    events.value = await listSecurity()
    account.security = await markSecuritySeen()
  } catch (caught) {
    error.value =
      caught instanceof ApiError
        ? translate('account.errorServer')
        : translate('account.errorOffline')
  } finally {
    loaded.value = true
  }
}
onMounted(load)

function title(event: SecurityEvent) {
  return translate(`security.kind.${event.kind}`, {
    name: event.username ?? '',
    by: event.detail.by ?? '',
    device: event.detail.device ?? '',
    freeMb: event.detail.freeMb ?? '',
    from:
      event.detail.from === 'file'
        ? translate('security.fromFile')
        : (event.detail.from ?? ''),
  })
}

function when(event: SecurityEvent) {
  return new Intl.DateTimeFormat(formatLocale.value, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(event.at))
}

/** The address it came from, when there is one: useful to tell home from elsewhere. */
function line(event: SecurityEvent) {
  return event.detail.address
    ? `${when(event)} · ${translate('security.from', { address: event.detail.address })}`
    : when(event)
}
</script>

<template>
  <section class="card security-card">
    <p class="hint">{{ $t('security.help') }}</p>
    <p v-if="loaded && !events.length && !error" class="muted">{{ $t('security.empty') }}</p>
    <ul v-if="events.length" class="security-list">
      <li
        v-for="event in events"
        :key="event.id"
        :class="{ important: event.important, unseen: event.unseen }"
      >
        <span class="security-icon"><AppIcon :name="ICON[event.kind]" :size="20" /></span>
        <span class="security-text">
          <strong>{{ title(event) }}</strong>
          <small class="muted">{{ line(event) }}</small>
        </span>
        <span v-if="event.unseen" class="new-tag">{{ $t('security.new') }}</span>
      </li>
    </ul>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>
