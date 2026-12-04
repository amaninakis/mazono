import { describe, expect, it } from 'vitest'
import { buildServer } from './app.ts'
import { openDatabase } from './database.ts'

async function server() {
  return await buildServer({
    database: openDatabase(':memory:'),
    now: () => 1_800_000_000_000,
  })
}

function login(origin?: string, forwardedFor?: string, remoteAddress = '203.0.113.7') {
  return {
    method: 'POST' as const,
    url: '/api/login',
    remoteAddress,
    headers: {
      host: 'elies.example.org',
      ...(origin ? { origin } : {}),
      ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
    },
    payload: { username: 'nobody', password: 'wrong-password-1' },
  }
}

describe('changes from other addresses', () => {
  it('refuses a change sent from a page at another address', async () => {
    const app = await server()
    const response = await app.inject(login('https://evil.example.org'))

    expect(response.statusCode).toBe(403)
    expect(response.json()).toEqual({ error: 'origin' })
  })

  it('lets through the app’s own pages, other ports of it, and scripts without an Origin', async () => {
    const app = await server()

    expect((await app.inject(login('https://elies.example.org'))).statusCode).toBe(401)
    expect((await app.inject(login('http://elies.example.org:8080'))).statusCode).toBe(401)
    expect((await app.inject(login())).statusCode).toBe(401)
  })
})

describe('forwarded addresses', () => {
  it('are believed only from a proxy on a private network', async () => {
    const app = await server()
    // Someone on the internet inventing a new address on every try still gets blocked.
    for (let i = 0; i < 10; i++) {
      await app.inject(login(undefined, `198.51.100.${i}`))
    }

    expect((await app.inject(login(undefined, '198.51.100.99'))).statusCode).toBe(429)

    // Behind Caddy or Tailscale (a private address) the visitor's address counts.
    const proxied = await server()
    for (let i = 0; i < 10; i++) {
      await proxied.inject(login(undefined, '198.51.100.1', '172.18.0.2'))
    }

    expect(
      (await proxied.inject(login(undefined, '198.51.100.2', '172.18.0.2'))).statusCode,
    ).toBe(401)
  })
})
