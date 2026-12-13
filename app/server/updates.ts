/**
 * Once a day, asks GitHub for Mazono's latest release, so the installation owner can be told
 * when a newer version is out (Settings and the home page). Nothing is sent but the request
 * itself; MAZONO_UPDATE_CHECK=off turns it off. A server without internet simply never hears.
 */

export const RELEASES_URL = 'https://api.github.com/repos/amaninakis/mazono/releases/latest'

export interface AvailableUpdate {
  /** "0.56.0" */
  version: string
  /** The release page, with what changed. */
  url: string
}

/** [major, minor, patch] of "v0.56.0", "0.56.0-alpha.1"…; undefined if it is not a version. */
function versionParts(version: string): number[] | undefined {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim())
  return match ? match.slice(1, 4).map(Number) : undefined
}

/** Whether `latest` is a newer version than `current`. */
export function isNewer(latest: string, current: string): boolean {
  const next = versionParts(latest)
  const now = versionParts(current)
  if (!next || !now) {
    return false
  }

  for (let i = 0; i < 3; i++) {
    if (next[i] !== now[i]) {
      return next[i] > now[i]
    }
  }

  return false
}

/** The newer release in GitHub's answer, if there is one. */
export function updateFrom(release: unknown, current: string): AvailableUpdate | undefined {
  if (!release || typeof release !== 'object') {
    return undefined
  }
  const { tag_name: tag, html_url: url, draft } = release as Record<string, unknown>
  if (typeof tag !== 'string' || typeof url !== 'string' || draft === true) {
    return undefined
  }
  if (!url.startsWith('https://github.com/') || !isNewer(tag, current)) {
    return undefined
  }

  return { version: tag.replace(/^v/, ''), url }
}

/**
 * Checks a minute after start, then every day. `onFound` gets the newer release, or
 * undefined once the server runs the latest one.
 */
export function watchForUpdates(input: {
  current: string
  onFound: (update: AvailableUpdate | undefined) => void
  fetcher?: typeof fetch
}): void {
  const fetcher = input.fetcher ?? fetch

  async function check() {
    try {
      const response = await fetcher(RELEASES_URL, {
        headers: { 'accept': 'application/vnd.github+json', 'user-agent': 'mazono' },
        signal: AbortSignal.timeout(15_000),
      })
      if (response.ok) {
        input.onFound(updateFrom(await response.json(), input.current))
      }
    } catch {
      // No internet, or GitHub did not answer: try again tomorrow.
    }
  }

  setTimeout(() => void check(), 60_000).unref()
  setInterval(() => void check(), 24 * 60 * 60_000).unref()
}
