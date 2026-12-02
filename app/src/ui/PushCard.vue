<script setup lang="ts">
import type { PushDevice, PushResult, PushTexts, SecurityKind } from '../core/security'
import { useTranslation } from 'i18next-vue'
import { computed, onMounted, ref } from 'vue'
import { ApiError, pushStatus, pushSubscribe, pushTest, pushUnsubscribe } from '../sync/api'
import { showToast } from './toast'

/**
 * Settings → Security: phone notifications for what shows in the list. Optional, per device;
 * the list and the dot on Settings work without them. Needs a browser that can receive them
 * (on an iPhone only once the app is on the home screen).
 */
const { t: translate } = useTranslation()

const KINDS: SecurityKind[] = [
  'new-device',
  'password-changed',
  'password-reset',
  'owner-reset',
  'blocked',
  'backup-failed',
  'disk-low',
  'passkey-added',
  'passkey-removed',
  'backup-restored',
]

const supported =
  window.isSecureContext &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window
/** iPhones and iPads only get them from an app added to the home screen. */
const needsHomeScreen =
  /iphone|ipad/i.test(navigator.userAgent) &&
  !window.matchMedia('(display-mode: standalone)').matches
const subscription = ref<PushSubscription | null>(null)
const busy = ref(false)
const error = ref('')
const denied = ref(supported && Notification.permission === 'denied')
const on = computed(() => !!subscription.value)
/** Every device of the owner with notifications on, this one marked. */
const devices = ref<PushDevice[]>([])
/** How the last test went, device by device. */
const results = ref<PushResult[] | null>(null)

/** "Chrome on Windows" from "Chrome · Windows". */
function deviceLabel(device: string) {
  const [browser, system] = device.split(' · ').map((part) => (part === '?' ? '' : part))
  if (browser && system) {
    return translate('devices.browserOn', { browser, system })
  }

  return browser || system || translate('devices.unknown')
}

async function refreshDevices() {
  try {
    devices.value = (await pushStatus()).devices
  } catch {
    // Offline: the list shows again next time.
  }
}

/** The texts in this phone's language, with {{name}} and the like left for the server. */
function texts(): PushTexts {
  const keep = {
    name: '{{name}}',
    by: '{{by}}',
    device: '{{device}}',
    freeMb: '{{freeMb}}',
    from: '{{from}}',
    interpolation: { escapeValue: false },
  }

  return {
    title: translate('security.pushTitle'),
    test: translate('security.pushTestText'),
    fromFile: translate('security.fromFile'),
    kinds: Object.fromEntries(
      KINDS.map((kind) => [kind, translate(`security.kind.${kind}`, keep)]),
    ),
  }
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const plain = atob(
    base64
      .replaceAll('-', '+')
      .replaceAll('_', '/')
      .padEnd(Math.ceil(base64.length / 4) * 4, '='),
  )

  return Uint8Array.from(plain, (character) => character.charCodeAt(0))
}

async function registration() {
  return await navigator.serviceWorker.ready
}

onMounted(async () => {
  if (!supported) {
    return
  }

  void refreshDevices()

  try {
    const existing = await (await registration()).pushManager.getSubscription()
    if (existing) {
      const status = await pushStatus(existing.endpoint)
      // Known to the server: send the texts again (the language may have changed).
      if (status.subscribed) {
        subscription.value = existing
        await pushSubscribe(existing.toJSON(), texts())
      }
    }
  } catch {
    // Offline or no service worker yet: the button still works later.
  }
})

async function turnOn() {
  error.value = ''
  busy.value = true

  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      denied.value = permission === 'denied'
      return
    }
    const { publicKey } = await pushStatus()
    const worker = await registration()
    const created = await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64ToBytes(publicKey),
    })
    await pushSubscribe(created.toJSON(), texts())
    subscription.value = created
    await refreshDevices()
    showToast({ title: translate('security.pushOn') })
  } catch (caught) {
    error.value =
      caught instanceof ApiError || !navigator.onLine
        ? translate('account.errorOffline')
        : translate('security.pushFailed')
  } finally {
    busy.value = false
  }
}

async function turnOff() {
  const current = subscription.value
  if (!current) {
    return
  }
  busy.value = true

  try {
    await pushUnsubscribe(current.endpoint)
    await current.unsubscribe()
    subscription.value = null
    results.value = null
    await refreshDevices()
  } catch {
    error.value = translate('account.errorOffline')
  } finally {
    busy.value = false
  }
}

async function test() {
  error.value = ''

  try {
    results.value = await pushTest()
  } catch {
    error.value = translate('account.errorOffline')
  }
}

/** Another device of the owner: stop sending to it (e.g. an old computer). */
async function removeDevice(device: PushDevice) {
  try {
    await pushUnsubscribe(device.endpoint)
    if (device.endpoint === subscription.value?.endpoint) {
      await subscription.value.unsubscribe()
      subscription.value = null
    }
    await refreshDevices()
  } catch {
    error.value = translate('account.errorOffline')
  }
}

function resultLine(result: PushResult) {
  const device = deviceLabel(result.device)
  if (result.ok) {
    return translate('security.pushSent', { device })
  }

  return result.status
    ? translate('security.pushNotSent', { device, status: result.status })
    : translate('security.pushNoAnswer', { device })
}
</script>

<template>
  <section class="card push-card">
    <h2>{{ $t('security.pushHeading') }}</h2>
    <p class="hint">{{ $t('security.pushHelp') }}</p>
    <p v-if="!supported" class="muted small">{{ $t('security.pushNotSupported') }}</p>
    <p v-else-if="needsHomeScreen && !on" class="muted small">
      {{ $t('security.pushHomeScreen') }}
    </p>
    <p v-else-if="denied && !on" class="muted small">{{ $t('security.pushDenied') }}</p>
    <div v-else class="actions wrap">
      <template v-if="on">
        <span class="push-on">{{ $t('security.pushOnHere') }}</span>
        <button type="button" class="btn ghost small" :disabled="busy" @click="turnOff">
          {{ $t('security.pushTurnOff') }}
        </button>
      </template>
      <button v-else type="button" class="btn" :disabled="busy" @click="turnOn">
        {{ $t('security.pushTurnOn') }}
      </button>
    </div>
    <template v-if="devices.length">
      <h3 class="push-devices-title">{{ $t('security.pushDevices') }}</h3>
      <ul class="device-list">
        <li v-for="device in devices" :key="device.endpoint">
          <span class="device-name">
            <strong>{{ deviceLabel(device.device) }}</strong>
            <small v-if="device.endpoint === subscription?.endpoint" class="muted">
              {{ $t('security.pushThisDevice') }}
            </small>
          </span>
          <button type="button" class="btn ghost small" @click="removeDevice(device)">
            {{ $t('passkeys.remove') }}
          </button>
        </li>
      </ul>
      <button type="button" class="btn ghost small" @click="test">
        {{ $t('security.pushTest') }}
      </button>
    </template>
    <div v-if="results" class="push-results" role="status">
      <p v-if="!results.length" class="muted">{{ $t('security.pushNoDevices') }}</p>
      <p v-for="(result, i) in results" :key="i" :class="result.ok ? 'ok' : 'error'">
        {{ resultLine(result) }}
      </p>
      <p v-if="results.some((result) => result.ok)" class="hint">
        {{ $t('security.pushNotShowing') }}
      </p>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>
