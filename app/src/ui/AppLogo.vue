<script setup lang="ts">
/**
 * The Mazono logo: the icon (an olive leaf in olive oil, on ripe olive) and the wordmark,
 * drawn in brand/ (see docs/BRAND.md). The wordmark's letters follow the theme;
 * `light` keeps them light, for the ripe-olive start-up screen.
 */
import { isDark } from './theme'

withDefaults(defineProps<{ size?: 'small' | 'large'; light?: boolean }>(), {
  size: 'small',
  light: false,
})

const BASE = import.meta.env.BASE_URL
</script>

<template>
  <span class="app-logo" :class="size">
    <img
      class="app-logo-icon"
      :src="`${BASE}${size === 'small' ? 'favicon.svg' : 'icon.svg'}`"
      alt=""
    />
    <img
      class="app-logo-word"
      :src="`${BASE}${light || isDark ? 'wordmark-light.svg' : 'wordmark.svg'}`"
      alt="Mazono"
    />
  </span>
</template>
