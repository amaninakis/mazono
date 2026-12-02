import { describe, expect, it } from 'vitest'
import { buildServer, SESSION_COOKIE } from './app.ts'
import { openDatabase } from './database.ts'
import { fillText } from './push.ts'

const TEXTS = {
  title: 'Mazono · Security',
  test: 'Notifications work',
  fromFile: 'a file',
  kinds: { 'new-device': '{{name}} signed in from a new device: {{device}}' },
}
const SUBSCRIPTION = {
  endpoint: 'https://push.example/abc',
  keys: { p256dh: 'key', auth: 'secret' },
}

function cookieOf(response: { cookies: { name: string; value: string }[] }) {
  const cookies: Record<string, string> = {}
  const cookie = response.cookies.find((x) => x.name === SESSION_COOKIE)
  if (cookie) {
    cookies[SESSION_COOKIE] = cookie.value
  }

  return cookies
}

async function serverWithOwner() {
  const sent: { endpoint: string; payload: { title: string; body: string } }[] = []
  const app = await buildServer({
    database: openDatabase(':memory:'),
    now: () => 1_800_000_000_000,
    async sendPush(subscription, payload) {
      sent.push({
        endpoint: subscription.endpoint,
        payload: JSON.parse(payload) as { title: string; body: string },
      })
      await Promise.resolve()
    },
  })
  const setup = await app.inject({
    method: 'POST',
    url: '/api/setup',
    payload: { username: 'andreas', password: 'olive-grove-1' },
  })

  return { app, owner: cookieOf(setup), sent }
}

describe('phone notifications', () => {
  it('fills in the event’s details', () => {
    expect(
      fillText('{{name}} on {{device}}{{missing}}', { name: 'giannis', device: 'iPhone' }),
    ).toBe('giannis on iPhone')
  })

  it('sends security events to the owner’s subscribed phones, in their own words', async () => {
    const server = await serverWithOwner()
    const key = await server.app.inject({ url: '/api/push', cookies: server.owner })

    expect(key.json()).toMatchObject({ subscribed: false })
    expect(key.json<{ publicKey: string }>().publicKey.length).toBeGreaterThan(40)

    await server.app.inject({
      method: 'POST',
      url: '/api/push/subscribe',
      cookies: server.owner,
      payload: { subscription: SUBSCRIPTION, texts: TEXTS },
    })
    await server.app.inject({
      method: 'POST',
      url: '/api/login',
      headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1' },
      payload: { username: 'andreas', password: 'olive-grove-1' },
    })
    await new Promise((resolve) => setTimeout(resolve, 10))

    expect(server.sent).toEqual([
      {
        endpoint: SUBSCRIPTION.endpoint,
        payload: {
          title: 'Mazono · Security',
          body: 'andreas signed in from a new device: Safari · iPhone',
        },
      },
    ])
  })

  it('sends a test, and stops after unsubscribing', async () => {
    const server = await serverWithOwner()
    await server.app.inject({
      method: 'POST',
      url: '/api/push/subscribe',
      cookies: server.owner,
      payload: { subscription: SUBSCRIPTION, texts: TEXTS },
    })
    await server.app.inject({ method: 'POST', url: '/api/push/test', cookies: server.owner })

    expect(server.sent.map((message) => message.payload.body)).toEqual(['Notifications work'])

    await server.app.inject({
      method: 'POST',
      url: '/api/push/unsubscribe',
      cookies: server.owner,
      payload: { endpoint: SUBSCRIPTION.endpoint },
    })
    await server.app.inject({ method: 'POST', url: '/api/push/test', cookies: server.owner })

    expect(server.sent).toHaveLength(1)
  })
})
