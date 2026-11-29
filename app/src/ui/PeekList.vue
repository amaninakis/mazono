<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppIcon from './AppIcon.vue'

/**
 * A long list that shows its first entries and half of the next one, faded, so it is plain
 * there is more. It does not scroll on its own (a swipe over it moves the page): tapping the
 * faded entry or the link under it shows every entry, and the link then puts it back.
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

function measure() {
  const element = list.value
  const entry = element?.children[props.shown] as HTMLElement | undefined
  if (!element || !entry || expanded.value) {
    height.value = undefined
    return
  }
  height.value = entry.offsetTop - element.offsetTop + entry.offsetHeight / 2
}

/** A tap on the faded entry shows the whole list instead of opening that entry. */
function tapHidden(event: MouseEvent) {
  const element = list.value
  if (expanded.value || height.value === undefined || !element) {
    return
  }
  const entries = [...element.children]
  const tapped = entries.findIndex((entry) => entry.contains(event.target as Node))
  if (tapped >= props.shown) {
    event.preventDefault()
    event.stopPropagation()
    toggle()
  }
}

function toggle() {
  expanded.value = !expanded.value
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
    :class="{ peeking: height !== undefined }"
    :style="height === undefined ? undefined : { maxHeight: `${height}px` }"
    @click.capture="tapHidden"
  >
    <slot />
  </ul>
  <button v-if="count > shown" type="button" class="link-btn peek-toggle" @click="toggle">
    {{ expanded ? lessLabel : moreLabel }}
    <AppIcon :name="expanded ? 'chevronUp' : 'chevronDown'" :size="18" />
  </button>
</template>
