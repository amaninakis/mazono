import { describe, expect, it } from 'vitest'
import { buildServer, SESSION_COOKIE } from './app.ts'
import { openDatabase } from './database.ts'
import { createOwnerReset, redeemOwnerReset, resetBanner } from './ownerReset.ts'

function cookieOf(response: { cookies: { name: string; value: string }[] }) {
  const cookies: Record<string, string> = {}
  const cookie = response.cookies.find((x) => x.name === SESSION_COOKIE)
  if (cookie) {
    cookies[SESSION_COOKIE] = cookie.value
  }

  return cookies
}

async function serverWithOwner() {
  const clock = 1_800_000_000_000
  const database = openDatabase(':memory:')
  const app = await buildServer({ database, now: () => clock })
  const setup = await app.inject({
    method: 'POST',
    url: '/api/setup',
    payload: { username: 'andreas', password: 'olive-grove-1' },
  })

  return {
    app,
    database,
    owner: cookieOf(setup),
    now: () => clock,
  }
}

describe('owner reset code', () => {
  it('works once, with any spacing or case', () => {
    const database = openDatabase(':memory:')
    const code = createOwnerReset(database, 0)

    expect(redeemOwnerReset(database, code.toLowerCase().replaceAll('-', ' '), 1000)).toBe(
      'ok',
    )

    expect(redeemOwnerReset(database, code, 2000)).toBe('none')
  })

  it('stops working after 15 minutes or five wrong tries', () => {
    const database = openDatabase(':memory:')
    const code = createOwnerReset(database, 0)

    expect(redeemOwnerReset(database, code, 16 * 60_000)).toBe('none')

    const next = createOwnerReset(database, 0)
    for (let i = 0; i < 5; i++) {
      expect(redeemOwnerReset(database, 'AAA-AAA-AAA', 1000)).toBe('wrong')
    }

    expect(redeemOwnerReset(database, next, 1000)).toBe('none')
  })

  it('prints the username and the code', () => {
    expect(resetBanner({ username: 'andreas', code: 'ABC-DEF-GHJ' })).toMatch(
      /andreas[\s\S]*ABC-DEF-GHJ/,
    )
  })
})

describe('POST /api/owner-reset', () => {
  it('sets a new password, signs every device out and this one in', async () => {
    const server = await serverWithOwner()
    const code = createOwnerReset(server.database, server.now())
    const response = await server.app.inject({
      method: 'POST',
      url: '/api/owner-reset',
      payload: { code, password: 'new-olive-press-7' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ user: { username: 'andreas', isOwner: true } })
    expect(
      (await server.app.inject({ url: '/api/me', cookies: server.owner })).statusCode,
    ).toBe(401)
    const login = await server.app.inject({
      method: 'POST',
      url: '/api/login',
      payload: { username: 'andreas', password: 'new-olive-press-7' },
    })

    expect(login.statusCode).toBe(200)
  })

  it('refuses a wrong code, no code, and a weak password', async () => {
    const server = await serverWithOwner()
    const none = await server.app.inject({
      method: 'POST',
      url: '/api/owner-reset',
      payload: { code: 'AAA-AAA-AAA', password: 'new-olive-press-7' },
    })

    expect(none.json()).toMatchObject({ error: 'reset-none' })

    createOwnerReset(server.database, server.now())
    const wrong = await server.app.inject({
      method: 'POST',
      url: '/api/owner-reset',
      payload: { code: 'AAA-AAA-AAA', password: 'new-olive-press-7' },
    })

    expect(wrong.statusCode).toBe(403)
    expect(wrong.json()).toMatchObject({ error: 'reset-code' })

    const weak = await server.app.inject({
      method: 'POST',
      url: '/api/owner-reset',
      payload: { code: 'AAA-AAA-AAA', password: 'short' },
    })

    expect(weak.json()).toMatchObject({ error: 'password-short' })
  })
})

describe('changing your own password', () => {
  it('signs out the other devices and keeps this one', async () => {
    const server = await serverWithOwner()
    const other = cookieOf(
      await server.app.inject({
        method: 'POST',
        url: '/api/login',
        payload: { username: 'andreas', password: 'olive-grove-1' },
      }),
    )
    const change = await server.app.inject({
      method: 'POST',
      url: '/api/password',
      cookies: server.owner,
      payload: { current: 'olive-grove-1', next: 'new-olive-press-7' },
    })

    expect(change.statusCode).toBe(200)
    expect(
      (await server.app.inject({ url: '/api/me', cookies: server.owner })).statusCode,
    ).toBe(200)

    expect((await server.app.inject({ url: '/api/me', cookies: other })).statusCode).toBe(401)
  })
})
