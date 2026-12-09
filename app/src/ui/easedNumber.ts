import type { Ref } from 'vue'
import { onBeforeUnmount, ref, watch } from 'vue'
import { reducedMotion } from './moments'

/**
 * A number that counts up (or down) to its new value instead of jumping, so work just saved
 * can be seen adding up. While `hold` is on (a form covers the page) it keeps the old value,
 * and starts counting a moment after the form has gone, where the person can see it.
 * `moving` is on while it counts, for a small bump on the figure.
 */
export function useEasedNumber(source: () => number, hold: Ref<boolean>, duration = 450) {
  const shown = ref(source())
  const moving = ref(false)
  let frame = 0
  let wait: ReturnType<typeof setTimeout> | undefined

  function countTo(target: number) {
    cancelAnimationFrame(frame)
    const from = shown.value
    if (from === target) {
      return
    }
    if (reducedMotion()) {
      shown.value = target
      return
    }
    const start = performance.now()
    moving.value = true

    function step(now: number) {
      const part = Math.min((now - start) / duration, 1)
      shown.value = from + (target - from) * (1 - (1 - part) ** 3)
      if (part < 1) {
        frame = requestAnimationFrame(step)
      } else {
        moving.value = false
      }
    }
    frame = requestAnimationFrame(step)
  }

  watch([source, hold], ([target, held]) => {
    clearTimeout(wait)
    if (!held) {
      // Let the sheet finish sliding away first (0.2 s).
      wait = setTimeout(countTo, 250, target)
    }
  })
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    clearTimeout(wait)
  })

  return { shown, moving }
}
