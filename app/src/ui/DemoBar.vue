<script setup lang="ts">
import { ref } from 'vue'
import { clearDemo, resetDemo, triesOwnGrove } from '../demo'
import AppModal from './AppModal.vue'

/**
 * Across the top of the online demo: whose data this is, the way back to the example, the way
 * to an empty grove of your own, and how to install Mazono. On a phone the buttons go on a
 * second row with their short names; the full name stays their accessible name.
 */
const INSTALL = 'https://github.com/amaninakis/mazono#run-it'
const ownGrove = triesOwnGrove()
const busy = ref(false)
const askingToClear = ref(false)

async function reset() {
  busy.value = true
  await resetDemo()
}

async function clear() {
  busy.value = true
  await clearDemo()
}
</script>

<template>
  <div class="demo-bar" role="note">
    <span class="demo-bar-text">{{ $t(ownGrove ? 'demo.ownBanner' : 'demo.banner') }}</span>
    <span class="demo-bar-actions">
      <button
        type="button"
        class="demo-bar-btn"
        :disabled="busy"
        :aria-label="$t('demo.reset')"
        @click="reset"
      >
        <span class="demo-long">{{ $t('demo.reset') }}</span>
        <span class="demo-short" aria-hidden="true">{{ $t('demo.resetShort') }}</span>
      </button>
      <button
        v-if="!ownGrove"
        type="button"
        class="demo-bar-btn"
        :disabled="busy"
        :aria-label="$t('demo.clear')"
        @click="askingToClear = true"
      >
        <span class="demo-long">{{ $t('demo.clear') }}</span>
        <span class="demo-short" aria-hidden="true">{{ $t('demo.clearShort') }}</span>
      </button>
      <a class="demo-bar-btn" :href="INSTALL" target="_blank" rel="noopener">
        {{ $t('demo.install') }}
      </a>
    </span>
  </div>
  <AppModal v-if="askingToClear" :title="$t('demo.clear')" @close="askingToClear = false">
    <p>{{ $t('demo.clearHelp') }}</p>
    <div class="actions">
      <button type="button" class="btn ghost" @click="askingToClear = false">
        {{ $t('common.cancel') }}
      </button>
      <button type="button" class="btn primary" :disabled="busy" @click="clear">
        {{ $t('demo.clearShort') }}
      </button>
    </div>
  </AppModal>
</template>
