import { describe, expect, it } from 'vitest'
import { neighbourTab, pageKey, settingsMove, tabOf } from './pages'

const tabs = ['/', '/journal', '/oil', '/money', '/reports', '/settings']

describe('swiping between pages', () => {
  it('knows which tab a page belongs to, including the pages opened from it', () => {
    expect(tabOf('/', tabs)).toBe(0)
    expect(tabOf('/entry/abc', tabs)).toBe(0)
    expect(tabOf('/journal', tabs)).toBe(1)
    expect(tabOf('/oil/new', tabs)).toBe(2)
    expect(tabOf('/money/123', tabs)).toBe(3)
    expect(tabOf('/settings/fields', tabs)).toBe(5)
    expect(tabOf('/oilcan', tabs)).toBe(-1)
  })

  it('goes to the neighbouring tab, and nowhere past the first and last', () => {
    expect(neighbourTab('/journal', tabs, 1)).toBe('/oil')
    expect(neighbourTab('/journal', tabs, -1)).toBe('/')
    expect(neighbourTab('/oil/new', tabs, 1)).toBe('/money')
    expect(neighbourTab('/', tabs, -1)).toBeUndefined()
    expect(neighbourTab('/settings/fields', tabs, 1)).toBeUndefined()
  })

  it('counts the task form and, without its own tab, the journal as the home tab', () => {
    const phone = ['/', '/oil', '/money', '/reports']

    expect(tabOf('/new', phone)).toBe(0)
    expect(tabOf('/journal', phone)).toBe(0)
    expect(neighbourTab('/journal', phone, 1)).toBe('/oil')
    expect(tabOf('/settings', phone)).toBe(-1)
  })

  it('follows the tabs this person can see', () => {
    const fewer = ['/journal', '/reports', '/settings']

    expect(neighbourTab('/journal', fewer, 1)).toBe('/reports')
    expect(neighbourTab('/journal', fewer, -1)).toBeUndefined()
  })
})

describe('settings opening and closing', () => {
  it('grows when Settings opens and shrinks when it is left', () => {
    expect(settingsMove('/money', '/settings')).toBe('open')
    expect(settingsMove('/', '/settings/fields')).toBe('open')
    expect(settingsMove('/settings/oil', '/oil')).toBe('close')
    expect(settingsMove('/settings', '/')).toBe('close')
  })

  it('does neither between its sections or elsewhere', () => {
    expect(settingsMove('/settings', '/settings/fields')).toBeUndefined()
    expect(settingsMove('/settings/fields', '/settings')).toBeUndefined()
    expect(settingsMove('/money', '/oil')).toBeUndefined()
    expect(settingsMove('/settingsx', '/')).toBeUndefined()
  })

  it('keeps Settings one page while its sections change', () => {
    expect(pageKey('/settings/fields')).toBe('/settings')
    expect(pageKey('/settings')).toBe('/settings')
    expect(pageKey('/oil/new')).toBe('/oil/new')
  })
})
