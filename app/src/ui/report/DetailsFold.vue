<script setup lang="ts">
import { ref } from 'vue'

/**
 * "Details": closed at first, so a report starts short; inside are the full tables and the
 * lines of each calculation, so nothing is lost.
 */
defineProps<{ title: string }>()
const open = ref(false)
</script>

<template>
  <section class="card details-fold">
    <button
      type="button"
      class="details-fold-head"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span>{{ title }}</span>
      <span class="details-fold-icon" aria-hidden="true">{{ open ? '⌃' : '⌄' }}</span>
    </button>
    <div v-if="open" class="details-fold-body">
      <slot />
    </div>
  </section>
</template>
