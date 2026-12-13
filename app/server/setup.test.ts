import { describe, expect, it } from 'vitest'
import {
  isOwnNetwork,
  newSetupCode,
  plainSetupCode,
  setupBanner,
  setupCodeMatches,
} from './setup.ts'

describe('setup code', () => {
  it('is three groups of three easy-to-read characters', () => {
    for (let i = 0; i < 50; i++) {
      expect(newSetupCode()).toMatch(
        /^[AC-HJKMNPQRT-Y34679]{3}(?:-[AC-HJKMNPQRT-Y34679]{3}){2}$/,
      )
    }

    expect(new Set(Array.from({ length: 50 }, () => newSetupCode())).size).toBe(50)
  })

  it('is accepted however it is typed', () => {
    expect(plainSetupCode(' 7kq-4mx 92p ')).toBe('7KQ4MX92P')
    expect(setupCodeMatches('7kq4mx92p', '7KQ-4MX-92P')).toBe(true)
    expect(setupCodeMatches('7KQ-4MX-92X', '7KQ-4MX-92P')).toBe(false)
    expect(setupCodeMatches('', '7KQ-4MX-92P')).toBe(false)
    expect(setupCodeMatches(undefined, '7KQ-4MX-92P')).toBe(false)
  })
})

describe('own network', () => {
  it('is a home-network, Tailscale or this computer’s visitor at such an address', () => {
    expect(isOwnNetwork('192.168.1.34', '192.168.1.20:8080')).toBe(true)
    expect(isOwnNetwork('::ffff:10.0.0.7', '10.0.0.2:8080')).toBe(true)
    expect(isOwnNetwork('100.101.4.9', 'raspberrypi.tail1234.ts.net')).toBe(true)
    expect(isOwnNetwork('127.0.0.1', 'localhost:8080')).toBe(true)
    expect(isOwnNetwork('fd7a:115c:a1e0::1', '[fd7a:115c:a1e0::2]:8080')).toBe(true)
    expect(isOwnNetwork('192.168.1.34', 'nas.local')).toBe(true)
    expect(isOwnNetwork('192.168.1.34', 'raspberrypi:8080')).toBe(true)
  })

  it('is not a visitor from the internet, nor a public address or domain', () => {
    expect(isOwnNetwork('203.0.113.9', '192.168.1.20:8080')).toBe(false)
    expect(isOwnNetwork('2001:db8::9', 'raspberrypi')).toBe(false)
    expect(isOwnNetwork('192.168.1.34', 'elies.example.org')).toBe(false)
    expect(isOwnNetwork('192.168.1.34', '198.51.100.4:8080')).toBe(false)
    expect(isOwnNetwork('not an address', 'localhost')).toBe(false)
  })
})

describe('setup banner', () => {
  it('shows the usual placeholder with the published port', () => {
    const banner = setupBanner({ code: '7KQ-4MX-92P', port: 8080 })

    expect(banner).toContain('http://<server-ip>:8080')
    expect(banner).toContain('setup code:  7KQ-4MX-92P')
    expect(banner).toContain('no code is needed')
  })

  it('shows the address set for the server instead', () => {
    const banner = setupBanner({ code: 'X', port: 8080, url: 'https://elies.example.org' })

    expect(banner).toContain('https://elies.example.org')
    expect(banner).not.toContain('<server-ip>')
  })
})
