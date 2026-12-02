<script setup lang="ts">
import type { PasskeyInfo } from '../core/syncFormat'
import { startRegistration } from '@simplewebauthn/browser'
import { useTranslation } from 'i18next-vue'
import { onMounted, ref } from 'vue'
import { formatLocale } from '../i18n'
import {
  ApiError,
  listPasskeys,
  passkeyOptions,
  removePasskey,
  savePasskey,
} from '../sync/api'
import { passkeysPossible, wasCancelled } from './passkeySupport'
import { showToast } from './toast'

/**
 * Settings → Account: passkeys, to sign in with the phone's fingerprint, face or screen lock
 * instead of typing the password. Only for signing in; the password keeps working.
 */
const { t: translate } = useTranslation()
const possible = passkeysPossible()
const passkeys = ref<PasskeyInfo[]>([])
const busy = ref(false)
const error = ref('')

function problem(caught: unknown) {
  if (caught instanceof ApiError) {
    return translate(
      caught.code === 'passkey-site' ? 'passkeys.errorSite' : 'passkeys.errorFailed',
    )
  }

  return translate('account.errorOffline')
}

async function load() {
  try {
    passkeys.value = await listPasskeys()
  } catch (caught) {
    error.value = problem(caught)
  }
}
onMounted(load)

async function add() {
  error.value = ''
  busy.value = true

  try {
    const options = await passkeyOptions()
    const response = await startRegistration({ optionsJSON: options })
    passkeys.value = await savePasskey(response)
    showToast({ title: translate('passkeys.added') })
  } catch (caught) {
    if (caught instanceof Error && caught.name === 'InvalidStateError') {
      error.value = translate('passkeys.errorAlready')
    } else if (!wasCancelled(caught)) {
      error.value = problem(caught)
    }
  } finally {
    busy.value = false
  }
}

async function remove(passkey: PasskeyInfo) {
  error.value = ''

  try {
    passkeys.value = await removePasskey(passkey.id)
    showToast({ title: translate('passkeys.removed', { name: label(passkey) }) })
  } catch (caught) {
    error.value = problem(caught)
  }
}

/** The kind of device it was added on, e.g. "Chrome on Android". */
function label(passkey: PasskeyInfo) {
  const [browser, system] = passkey.device
    .split(' · ')
    .map((part) => (part === '?' ? '' : part))
  if (browser && system) {
    return translate('devices.browserOn', { browser, system })
  }

  return browser || system || translate('devices.unknown')
}

function day(time: number) {
  return new Intl.DateTimeFormat(formatLocale.value, { dateStyle: 'medium' }).format(
    new Date(time),
  )
}

function line(passkey: PasskeyInfo) {
  const added = translate('passkeys.addedOn', { date: day(passkey.createdAt) })

  return passkey.lastUsed
    ? `${added} · ${translate('passkeys.usedOn', { date: day(passkey.lastUsed) })}`
    : added
}
</script>

<template>
  <section class="card passkeys-card">
    <h2>{{ $t('passkeys.title') }}</h2>
    <p class="hint">{{ $t('passkeys.help') }}</p>
    <ul v-if="passkeys.length" class="device-list">
      <li v-for="passkey in passkeys" :key="passkey.id">
        <span class="device-name">
          <strong>{{ label(passkey) }}</strong>
          <small class="muted">{{ line(passkey) }}</small>
        </span>
        <button type="button" class="btn ghost small" @click="remove(passkey)">
          {{ $t('passkeys.remove') }}
        </button>
      </li>
    </ul>
    <button v-if="possible" type="button" class="btn" :disabled="busy" @click="add">
      {{ $t('passkeys.add') }}
    </button>
    <p v-else class="muted small">{{ $t('passkeys.notPossible') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>
