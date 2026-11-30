<script setup lang="ts">
/**
 * A report's one chart: a title, the chips that pick what it shows (slot `choices`), the chart
 * itself, and one sentence that says what to see in it.
 */
defineProps<{ title: string; caption?: string }>()
</script>

<template>
  <section class="card chart-card">
    <h3>{{ title }}</h3>
    <div v-if="$slots.choices" class="chart-card-choices">
      <slot name="choices" />
    </div>
    <slot />
    <p v-if="caption" class="chart-card-caption">{{ caption }}</p>
  </section>
</template>
