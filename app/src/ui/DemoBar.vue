<script setup lang="ts">
import { ref } from 'vue'
import { resetDemo } from '../demo'

/** Across the top of the online demo: it is made-up data, and the way back to it. */
const INSTALL = 'https://github.com/amaninakis/mazono#run-it'
const resetting = ref(false)

async function reset() {
  resetting.value = true
  await resetDemo()
}
</script>

<template>
  <div class="demo-bar" role="note">
    <span class="demo-bar-text">{{ $t('demo.banner') }}</span>
    <button type="button" class="demo-bar-btn" :disabled="resetting" @click="reset">
      {{ $t('demo.reset') }}
    </button>
    <a class="demo-bar-btn" :href="INSTALL" target="_blank" rel="noopener">
      {{ $t('demo.install') }}
    </a>
  </div>
</template>
