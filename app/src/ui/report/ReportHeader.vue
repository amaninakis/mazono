<script setup lang="ts">
/**
 * The top of every report: its title, the question it answers, and on the right the control
 * that picks the year or what to compare with (a slot), with an optional small label above it.
 */
defineProps<{ title: string; question: string; controlLabel?: string }>()
</script>

<template>
  <header class="report-head">
    <div class="report-head-text">
      <h2>{{ title }}</h2>
      <p>{{ question }}</p>
    </div>
    <div v-if="$slots.default" class="report-head-control">
      <span v-if="controlLabel" class="report-head-label">{{ controlLabel }}</span>
      <slot />
    </div>
  </header>
</template>
