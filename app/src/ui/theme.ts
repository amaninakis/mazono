import { computed, ref } from 'vue'

/** Light, dark, or as the phone is set (auto). Kept per phone, like the language. */
export type ThemeChoice = 'auto' | 'light' | 'dark'

export const THEME_CHOICES: readonly ThemeChoice[] = ['auto', 'light', 'dark']

const STORAGE_KEY = 'mazono.theme'
const HILL = { light: '#dce5c4', dark: '#25301c' }

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'auto'
  } catch {
    return 'auto'
  }
}

const phoneQuery =
  typeof window === 'undefined' ? undefined : window.matchMedia('(prefers-color-scheme: dark)')
const phoneDark = ref(phoneQuery?.matches ?? false)
phoneQuery?.addEventListener('change', (event) => {
  phoneDark.value = event.matches
  applyTheme()
})

/** The theme chosen on this phone. */
export const themeChoice = ref<ThemeChoice>(readChoice())

/** Whether the dark theme is showing now. */
export const isDark = computed(
  () => themeChoice.value === 'dark' || (themeChoice.value === 'auto' && phoneDark.value),
)

/**
 * Show the chosen theme: the `dark` class on the page (styles.css) and the colour of the
 * phone's status bar. public/theme.js does the same before the page is first drawn.
 */
export function applyTheme() {
  if (typeof document === 'undefined') {
    return
  }
  document.documentElement.classList.toggle('dark', isDark.value)

  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = isDark.value ? HILL.dark : HILL.light
  }
}

export function setTheme(choice: ThemeChoice) {
  themeChoice.value = choice

  try {
    localStorage.setItem(STORAGE_KEY, choice)
  } catch {
    // private browsing: the choice lasts until the app is closed
  }
  applyTheme()
}
