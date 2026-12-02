<script setup lang="ts">
import type { PushTexts, SecurityKind } from '../core/security'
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
  } catch {
    error.value = translate('account.errorOffline')
  } finally {
    busy.value = false
  }
}

async function test() {
  try {
    await pushTest()
  } catch {
    error.value = translate('account.errorOffline')
  }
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
        <button type="button" class="btn ghost small" @click="test">
          {{ $t('security.pushTest') }}
        </button>
        <button type="button" class="btn ghost small" :disabled="busy" @click="turnOff">
          {{ $t('security.pushTurnOff') }}
        </button>
      </template>
      <button v-else type="button" class="btn" :disabled="busy" @click="turnOn">
        {{ $t('security.pushTurnOn') }}
      </button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>
