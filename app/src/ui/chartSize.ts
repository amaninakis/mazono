import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/**
 * The size a line chart is drawn at: as wide as the space it has, and a little taller on a
 * wide screen, so it fills a computer's card instead of floating in white space. Its drawing
 * units are screen pixels, so its text stays the size of the text around it at any width.
 * On a phone it keeps `phoneHeight`; on a wide screen it grows to at most `maxHeight`.
 */
export function useChartSize(
  element: Readonly<Ref<HTMLElement | null>>,
  options: { phoneWidth?: number; phoneHeight: number; maxHeight?: number },
) {
  const phoneWidth = options.phoneWidth ?? 340
  const width = ref(phoneWidth)
  const height = ref(options.phoneHeight)
  let observer: ResizeObserver | undefined

  function fit(available: number) {
    if (!(available > 0)) {
      return
    }
    width.value = Math.max(280, Math.round(available))
    const grown = Math.round(width.value * 0.42)
    height.value = Math.min(options.maxHeight ?? 360, Math.max(options.phoneHeight, grown))
  }

  onMounted(() => {
    if (!element.value) {
      return
    }
    fit(element.value.clientWidth)
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((items) => fit(items[0]?.contentRect.width ?? 0))
      observer.observe(element.value)
    }
  })
  onBeforeUnmount(() => observer?.disconnect())

  return { width, height }
}
