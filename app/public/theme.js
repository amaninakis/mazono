// Runs before the page is drawn, so a phone set to light never flashes the dark theme (or the
// other way round). The choice is kept per phone; src/ui/theme.ts keeps it up to date.
function savedTheme() {
  try {
    return localStorage.getItem('mazono.theme') ?? 'auto'
  } catch {
    return 'auto'
  }
}

const themeChoice = savedTheme()
document.documentElement.classList.toggle(
  'dark',
  themeChoice === 'dark' ||
    (themeChoice !== 'light' && globalThis.matchMedia('(prefers-color-scheme: dark)').matches),
)
