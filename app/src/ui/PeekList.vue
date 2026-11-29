<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppIcon from './AppIcon.vue'

/**
 * A long list that shows its first entries and half of the next one, faded, so it is plain
 * there is more to scroll to. The fade goes away at the end of the list. A link under it
 * shows every entry, and then puts the list back the way it was.
 */
const props = withDefaults(
  defineProps<{
    /** How many entries the list has; the link only shows when they do not all fit. */
    count: number
    /** Text of the link that shows every entry. */
    moreLabel: string
    lessLabel: string
    /** Entries shown before the half one. */
    shown?: number
  }>(),
  { shown: 3 },
)

const list = useTemplateRef<HTMLUListElement>('list')
const expanded = ref(false)
const height = ref<number>()
const atEnd = ref(false)

function measure() {
  const element = list.value
  const entry = element?.children[props.shown] as HTMLElement | undefined
  if (!element || !entry || expanded.value) {
    height.value = undefined
    return
  }
  height.value = entry.offsetTop - element.offsetTop + entry.offsetHeight / 2
  updateEnd()
}

function updateEnd() {
  const element = list.value
  if (!element) {
    return
  }
  atEnd.value = element.scrollTop + element.clientHeight >= element.scrollHeight - 2
}

function toggle() {
  expanded.value = !expanded.value
  if (list.value) {
    list.value.scrollTop = 0
  }
  void nextTick(measure)
  if (!expanded.value) {
    // Back to the short list: keep its top in sight.
    list.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
}

watch(
  () => props.count,
  async () => {
    expanded.value = false
    await nextTick()
    measure()
  },
)

let observer: ResizeObserver | undefined
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && list.value) {
    observer = new ResizeObserver(() => measure())
    observer.observe(list.value)
  }
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <ul
    ref="list"
    class="list peek-list"
    :class="{ 'peeking': height !== undefined, 'more-below': height !== undefined && !atEnd }"
    :style="height === undefined ? undefined : { maxHeight: `${height}px` }"
    @scroll.passive="updateEnd"
  >
    <slot />
  </ul>
  <button v-if="count > shown" type="button" class="link-btn peek-toggle" @click="toggle">
    {{ expanded ? lessLabel : moreLabel }}
    <AppIcon :name="expanded ? 'chevronUp' : 'chevronDown'" :size="18" />
  </button>
</template>
