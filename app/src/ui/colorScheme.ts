import { isDark } from './theme'

/**
 * Whether the dark theme is showing (chosen in Settings, or the phone's setting). Some texts
 * describe colours, which are the other way round in the dark theme: there, stronger
 * shades are lighter.
 */
export function usePrefersDark() {
  return isDark
}
