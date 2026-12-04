import type { PasskeyInfo } from '../src/core/syncFormat.ts'
import { describe, expect, it } from 'vitest'
import { buildServer, SESSION_COOKIE } from './app.ts'
import { openDatabase } from './database.ts'

/*
 * The checks around passkeys. Creating and using one needs a real authenticator: that is tried
 * in a browser with a virtual one (Chrome's WebAuthn emulation), not here.
 */

const ORIGIN = 'http://localhost'

function cookieOf(response: { cookies: { name: string; value: string }[] }) {
  const cookies: Record<string, string> = {}
  const cookie = response.cookies.find((x) => x.name === SESSION_COOKIE)
  if (cookie) {
    cookies[SESSION_COOKIE] = cookie.value
  }

  return cookies
}

async function serverWithOwner() {
  const database = openDatabase(':memory:')
  const app = await buildServer({ database, now: () => 1_800_000_000_000 })
  const setup = await app.inject({
    method: 'POST',
    url: '/api/setup',
    payload: { username: 'andreas', password: 'olive-grove-1' },
  })
  const owner = cookieOf(setup)
  const userId = setup.json<{ user: { id: string } }>().user.id

  function addPasskey(id: string, forUser = userId) {
    database
      .prepare(
        "INSERT INTO passkeys (id, user_id, public_key, device, created_at) VALUES (?, ?, 'x', 'Chrome · Android', 1)",
      )
      .run(id, forUser)
  }

  return { app, database, owner, userId, addPasskey }
}

describe('passkeys', () => {
  it('offers to add one only for the address the app was opened at', async () => {
    const { app, owner } = await serverWithOwner()
    const options = await app.inject({
      method: 'POST',
      url: '/api/passkeys/options',
      headers: { origin: ORIGIN, host: 'localhost' },
      cookies: owner,
      payload: {},
    })

    expect(options.statusCode).toBe(200)
    expect(options.json()).toMatchObject({ rp: { id: 'localhost', name: 'Mazono' } })

    const elsewhere = await app.inject({
      method: 'POST',
      url: '/api/passkeys/options',
      headers: { origin: 'https://evil.example', host: 'localhost' },
      cookies: owner,
      payload: {},
    })

    // Refused before it gets there: a change from a page at another address.
    expect(elsewhere.statusCode).toBe(403)
    expect(elsewhere.json()).toMatchObject({ error: 'origin' })
  })

  it('lists and removes the account’s own passkeys only', async () => {
    const server = await serverWithOwner()
    server.addPasskey('key-1')
    const list = await server.app.inject({ url: '/api/passkeys', cookies: server.owner })

    expect(list.json<PasskeyInfo[]>()).toEqual([
      { id: 'key-1', device: 'Chrome · Android', createdAt: 1 },
    ])

    const removed = await server.app.inject({
      method: 'POST',
      url: '/api/passkeys/key-1/remove',
      cookies: server.owner,
    })

    expect(removed.json()).toEqual([])
  })

  it('refuses to sign in with a passkey it does not know', async () => {
    const { app } = await serverWithOwner()
    const start = await app.inject({
      method: 'POST',
      url: '/api/passkey-login/options',
      headers: { origin: ORIGIN, host: 'localhost' },
      payload: {},
    })
    const { challengeId } = start.json<{ challengeId: string }>()
    const login = await app.inject({
      method: 'POST',
      url: '/api/passkey-login',
      headers: { origin: ORIGIN, host: 'localhost' },
      payload: { challengeId, response: { id: 'nope', rawId: 'nope', type: 'public-key' } },
    })

    expect(login.statusCode).toBe(401)
    expect(login.cookies).toEqual([])
  })

  it('go away when someone is given a new temporary password', async () => {
    const server = await serverWithOwner()
    // A grove (made by syncing it) with Giannis in it.
    await server.app.inject({
      method: 'POST',
      url: '/api/sync',
      cookies: server.owner,
      payload: { farmId: 'grove', since: 0, clientNow: 1_800_000_000_000, changes: [] },
    })
    await server.app.inject({
      method: 'POST',
      url: '/api/farms/grove/members',
      cookies: server.owner,
      payload: {
        username: 'giannis',
        password: 'temp-olive-12',
        role: 'user',
        permissions: {},
      },
    })
    const giannis = server.database
      .prepare("SELECT id FROM users WHERE username = 'giannis'")
      .get() as { id: string }
    server.addPasskey('key-g', giannis.id)
    await server.app.inject({
      method: 'POST',
      url: `/api/farms/grove/members/${giannis.id}/password`,
      cookies: server.owner,
      payload: { password: 'temp-olive-34' },
    })
    const left = server.database
      .prepare('SELECT COUNT(*) AS count FROM passkeys WHERE user_id = ?')
      .get(giannis.id) as { count: number }

    expect(left.count).toBe(0)
  })
})
