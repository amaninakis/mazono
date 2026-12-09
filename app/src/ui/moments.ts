import { ref } from 'vue'

/**
 * Feedback that grows with how rare the moment is: every save gets a quick pulse on its
 * button, a field finished a little more, and the end of the harvest is the one real
 * celebration, played on the home page (docs/DESIGN.md, "Confirming success").
 */

/** Set when a save finished the harvest; the home page plays the celebration and clears it. */
export const harvestJustFinished = ref(false)

/** A short vibration where the phone allows it (Android; iPhones ignore it). */
export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // Some browsers refuse vibration outright; the moment still shows on screen.
  }
}

/** Whether the person has asked their phone for less motion. */
export function reducedMotion() {
  return (
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}
