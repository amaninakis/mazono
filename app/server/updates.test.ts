import { describe, expect, it } from 'vitest'
import { isNewer, updateFrom } from './updates.ts'

describe('update check', () => {
  it('compares versions number by number', () => {
    expect(isNewer('v0.56.0', '0.55.1')).toBe(true)
    expect(isNewer('v0.55.10', '0.55.9')).toBe(true)
    expect(isNewer('v1.0.0', '0.99.0')).toBe(true)
    expect(isNewer('v0.55.1', '0.55.1')).toBe(false)
    expect(isNewer('v0.54.0', '0.55.1')).toBe(false)
    expect(isNewer('nightly', '0.55.1')).toBe(false)
  })

  it('takes the release page only from a newer, published GitHub release', () => {
    const release = {
      tag_name: 'v0.56.0',
      html_url: 'https://github.com/amaninakis/mazono/releases/tag/v0.56.0',
    }

    expect(updateFrom(release, '0.55.1')).toEqual({ version: '0.56.0', url: release.html_url })
    expect(updateFrom(release, '0.56.0')).toBeUndefined()
    expect(updateFrom({ ...release, draft: true }, '0.55.1')).toBeUndefined()
    expect(
      updateFrom({ ...release, html_url: 'https://evil.example/x' }, '0.55.1'),
    ).toBeUndefined()

    expect(updateFrom('nonsense', '0.55.1')).toBeUndefined()
  })
})
