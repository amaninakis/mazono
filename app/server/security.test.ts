import type { SecurityEvent } from '../src/core/security.ts'
import type { AccountInfo } from '../src/core/syncFormat.ts'
import { describe, expect, it } from 'vitest'
import { buildServer, SESSION_COOKIE } from './app.ts'
import { openDatabase } from './database.ts'
import { loggedSince, logSecurity, securitySummary } from './security.ts'

const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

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
    headers: { 'user-agent': ANDROID_CHROME },
    payload: { username: 'andreas', password: 'olive-grove-1' },
  })

  return { app, database, owner: cookieOf(setup) }
}

async function signIn(
  app: Awaited<ReturnType<typeof buildServer>>,
  password: string,
  userAgent: string,
  ip = '10.0.0.1',
) {
  return await app.inject({
    method: 'POST',
    url: '/api/login',
    remoteAddress: ip,
    headers: { 'user-agent': userAgent },
    payload: { username: 'andreas', password },
  })
}

async function events(server: Awaited<ReturnType<typeof serverWithOwner>>) {
  const response = await server.app.inject({ url: '/api/security', cookies: server.owner })
  return response.json<SecurityEvent[]>()
}

describe('security list', () => {
  it('tells about a new kind of device, not the one used at setup or a browser update', async () => {
    const server = await serverWithOwner()
    await signIn(server.app, 'olive-grove-1', ANDROID_CHROME.replace('131.0', '132.0'))

    expect(await events(server)).toEqual([])

    await signIn(server.app, 'olive-grove-1', IPHONE_SAFARI)
    await signIn(server.app, 'olive-grove-1', IPHONE_SAFARI)
    const list = await events(server)

    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({
      kind: 'new-device',
      username: 'andreas',
      detail: { device: 'Safari · iPhone' },
      unseen: true,
    })
  })

  it('tells once when wrong passwords block an account', async () => {
    const server = await serverWithOwner()
    for (let i = 0; i < 12; i++) {
      await signIn(server.app, 'wrong-password', ANDROID_CHROME, '10.0.0.9')
    }
    const blocked = (await events(server)).filter((event) => event.kind === 'blocked')

    expect(blocked).toHaveLength(1)
    expect(blocked[0]).toMatchObject({ username: 'andreas', detail: { address: '10.0.0.9' } })
  })

  it('is only for the owner, and the dot goes once it is seen', async () => {
    const server = await serverWithOwner()
    await signIn(server.app, 'olive-grove-1', IPHONE_SAFARI)
    const me = (
      await server.app.inject({ url: '/api/me', cookies: server.owner })
    ).json<AccountInfo>()

    expect(me.security).toEqual({ unseen: 1, important: 0 })

    const seen = await server.app.inject({
      method: 'POST',
      url: '/api/security/seen',
      cookies: server.owner,
    })

    expect(seen.json()).toEqual({ unseen: 0, important: 0 })
    expect((await events(server))[0]).toMatchObject({ unseen: false })
    expect((await server.app.inject({ url: '/api/security' })).statusCode).toBe(401)
  })

  it('counts important events and keeps track of what was logged', () => {
    const database = openDatabase(':memory:')
    logSecurity(database, { kind: 'disk-low', detail: { freeMb: '300' } }, 1000)
    logSecurity(database, { kind: 'password-changed', username: 'giannis' }, 2000)

    expect(securitySummary(database)).toEqual({ unseen: 2, important: 1 })
    expect(loggedSince(database, 'disk-low', 500)).toBe(true)
    expect(loggedSince(database, 'disk-low', 1500)).toBe(false)
  })
})
