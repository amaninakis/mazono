/**
 * Which bottom-menu tab a page belongs to, by its path: a tab's own pages and the pages opened
 * from it ("/oil/new" is the Oil tab's, "/settings/fields" the Settings tab's). The home tab
 * ("/") also owns the pages opened from the home page: the task form ("/new", "/entry/…") and,
 * when it has no tab of its own, the journal. -1 when none of `tabs` fits.
 */
export function tabOf(path: string, tabs: string[]) {
  const own = tabs.findIndex(
    (tab) => tab !== '/' && (path === tab || path.startsWith(`${tab}/`)),
  )
  if (own !== -1) {
    return own
  }

  const fromHome =
    path === '/' ||
    path === '/new' ||
    path.startsWith('/entry/') ||
    path.startsWith('/journal')

  return fromHome ? tabs.indexOf('/') : -1
}

/** The tab `step` away (-1 the one before, +1 the one after), or undefined past either end. */
export function neighbourTab(path: string, tabs: string[], step: -1 | 1) {
  const index = tabOf(path, tabs)
  return index === -1 ? undefined : tabs[index + step]
}

/** Settings and its sections ("/settings", "/settings/fields"). */
function isSettings(path: string) {
  return path === '/settings' || path.startsWith('/settings/')
}

/**
 * Whether going from `from` to `to` opens Settings (it grows from the gear) or leaves it (it
 * shrinks back into the gear). Moving between its sections is neither.
 */
export function settingsMove(from: string, to: string): 'open' | 'close' | undefined {
  if (!isSettings(from) && isSettings(to)) {
    return 'open'
  }
  if (isSettings(from) && !isSettings(to)) {
    return 'close'
  }

  return undefined
}

/**
 * The page a path shows, for keeping it on screen: Settings stays one page while its sections
 * change, so the list keeps its place and its highlight can slide.
 */
export function pageKey(path: string) {
  return isSettings(path) ? '/settings' : path
}
