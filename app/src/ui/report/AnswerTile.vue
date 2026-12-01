<script setup lang="ts">
/**
 * One of the large numbers that answer a report's question: its name, the number (with its
 * unit at the same weight, and a smaller remark such as "(estimate)"), up to two short lines
 * of what it is or where it comes from, and how it changed, said in words with ▲ or ▼ so it
 * never depends on colour alone (or, with `up` left out, a plain grey note such as "last
 * year 4 days", for numbers that are neither better nor worse). `wide` spans the whole row.
 */
defineProps<{
  label: string
  value: string
  remark?: string
  /** What the number measures, when the label does not say it ("Olive oil produced"). */
  what?: string
  notes?: string[]
  change?: { text: string; up?: boolean }
  /** 0–1: shows a progress bar under the number. */
  progress?: number
  wide?: boolean
  badge?: string
}>()
</script>

<template>
  <div class="answer-tile" :class="{ wide }">
    <span v-if="badge" class="answer-badge">{{ badge }}</span>
    <span class="answer-label">{{ label }}</span>
    <span class="answer-value"
      ><strong>{{ value }}</strong
      ><small v-if="remark"> {{ remark }}</small></span
    >
    <span
      v-if="progress != null"
      class="badge-bar"
      role="progressbar"
      :aria-label="label"
      :aria-valuenow="Math.round(progress * 100)"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <span :style="{ width: `${Math.round(progress * 100)}%` }"></span>
    </span>
    <span v-if="what" class="answer-what">{{ what }}</span>
    <span v-for="note in notes ?? []" :key="note" class="answer-note">{{ note }}</span>
    <span v-if="change && change.up == null" class="change-chip neutral">{{
      change.text
    }}</span>
    <span v-else-if="change" class="change-chip" :class="change.up ? 'up' : 'down'"
      >{{ change.up ? '▲' : '▼' }} {{ change.text }}</span
    >
  </div>
</template>
