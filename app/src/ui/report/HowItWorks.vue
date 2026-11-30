<script setup lang="ts">
import { ref } from 'vue'
import AppModal from '../AppModal.vue'

/** "How these are worked out": the long notes, one tap away instead of on the page. */
defineProps<{ notes: string[] }>()
const open = ref(false)
</script>

<template>
  <button type="button" class="link-btn how-it-works" @click="open = true">
    <span class="how-it-works-icon" aria-hidden="true">i</span>
    {{ $t('reports.how') }}
  </button>
  <AppModal v-if="open" :title="$t('reports.how')" @close="open = false">
    <p v-for="note in notes" :key="note" class="how-note">{{ note }}</p>
    <div class="actions">
      <button type="button" class="btn primary" @click="open = false">
        {{ $t('common.close') }}
      </button>
    </div>
  </AppModal>
</template>
