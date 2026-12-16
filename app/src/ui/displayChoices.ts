import type { DisplayChoices } from '../core/displayChoices'
import { ref } from 'vue'
import { readDisplayChoices } from '../core/displayChoices'

/* How numbers, dates and the yield are written on this phone (core/displayChoices.ts). */

const STORAGE_KEY = 'mazono.display'

function readSaved(): DisplayChoices {
  try {
    return readDisplayChoices(localStorage.getItem(STORAGE_KEY))
  } catch {
    return {} // storage blocked (some private modes)
  }
}

/** The choices made on this phone; what is not here follows the grove. */
export const phoneDisplay = ref<DisplayChoices>(readSaved())

export function chooseDisplay(choice: DisplayChoices) {
  phoneDisplay.value = { ...phoneDisplay.value, ...choice }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(phoneDisplay.value))
  } catch {
    // private browsing: the choice lasts until the app is closed
  }
}
