<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'

/**
 * Shown when the app is opened over plain http from another computer: what that risks, when
 * it is fine (your own network, or a VPN such as Tailscale that encrypts on its own), and
 * the easy ways to https. Plain http keeps working; once dismissed it stays away on this
 * device.
 */
const DISMISSED_KEY = 'mazono.httpWarningDismissed'
const README_HTTPS = 'https://github.com/amaninakis/mazono#run-it'

function dismissedBefore(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

/** http, and not this computer itself (localhost counts as secure). */
const shown = ref(!window.isSecureContext && !dismissedBefore())
const open = ref(false)

function dismiss() {
  shown.value = false

  try {
    localStorage.setItem(DISMISSED_KEY, '1')
  } catch {
    // Private browsing: it will show again next time, nothing worse.
  }
}
</script>

<template>
  <section v-if="shown" class="card http-warning" role="note">
    <div class="http-warning-head">
      <AppIcon name="lock" :size="20" class="http-warning-icon" />
      <strong>{{ $t('httpWarning.title') }}</strong>
    </div>
    <p>{{ $t('httpWarning.summary') }}</p>
    <template v-if="open">
      <p>{{ $t('httpWarning.risks') }}</p>
      <p>{{ $t('httpWarning.fine') }}</p>
      <p class="http-warning-subtitle">{{ $t('httpWarning.waysTitle') }}</p>
      <ul>
        <li>{{ $t('httpWarning.wayTailscale') }}</li>
        <li>{{ $t('httpWarning.wayDomain') }}</li>
      </ul>
      <p>
        <a :href="README_HTTPS" target="_blank" rel="noopener">{{
          $t('httpWarning.guide')
        }}</a>
      </p>
    </template>
    <div class="actions wrap">
      <button v-if="!open" type="button" class="btn ghost small" @click="open = true">
        {{ $t('httpWarning.more') }}
      </button>
      <button type="button" class="btn ghost small" @click="dismiss">
        {{ $t('httpWarning.dismiss') }}
      </button>
    </div>
  </section>
</template>
