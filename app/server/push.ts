import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { DatabaseSync } from 'node:sqlite'
import type { PushSubscription } from 'web-push'
import type { PushDevice, PushResult, PushTexts } from '../src/core/security.ts'
import { generateVAPIDKeys, sendNotification } from 'web-push'
import { readMeta, writeMeta } from './database.ts'
import { onSecurityEvent } from './security.ts'

/*
 * Phone notifications for the installation owner: every security event (server/security.ts)
 * is also sent to the phones the owner turned them on for (Web Push, no other service to set
 * up). Optional: the list in Settings → Security and the dot on Settings work without them.
 *
 * The server has no translations, so each phone sends its own texts when it subscribes (in
 * its language, with {{name}} and the like left in), and the server fills them in.
 */

const KEYS_KEY = 'vapidKeys'
/** Who sends: push services want a contact address or page. */
const SUBJECT = 'https://github.com/amaninakis/mazono'

interface StoredSubscription {
  endpoint: string
  subscription: string
  texts: string
  device: string
  created_at: number
}

/** The server's own key pair for Web Push, made on first use. */
export function pushKeys(database: DatabaseSync): { publicKey: string; privateKey: string } {
  const stored = readMeta(database, KEYS_KEY)
  if (stored) {
    return JSON.parse(stored) as { publicKey: string; privateKey: string }
  }
  const keys = generateVAPIDKeys()
  writeMeta(database, KEYS_KEY, JSON.stringify(keys))

  return keys
}

/** "{{name}} signed in…" with the event's details put in. */
export function fillText(template: string, values: Record<string, string>): string {
  return template.replaceAll(/\{\{(\w+)\}\}/g, (_match, key: string) => values[key] ?? '')
}

export interface PushContext {
  database: DatabaseSync
  now: () => number
  installationOwner: (
    request: FastifyRequest,
    reply: FastifyReply,
  ) => { id: string } | undefined
  /** "Chrome · Windows", to tell the owner's devices apart. */
  deviceKey: (request: FastifyRequest) => string
  /** For tests: instead of the push service. */
  send?: (subscription: PushSubscription, payload: string) => Promise<void>
}

export function registerPushRoutes(app: FastifyInstance, context: PushContext): void {
  const { database } = context

  async function deliver(subscription: PushSubscription, payload: string) {
    if (context.send) {
      await context.send(subscription, payload)
      return
    }
    const keys = pushKeys(database)
    await sendNotification(subscription, payload, {
      vapidDetails: {
        subject: SUBJECT,
        publicKey: keys.publicKey,
        privateKey: keys.privateKey,
      },
      TTL: 24 * 3600,
    })
  }

  /** Sends to every phone of the owner; ones the push service no longer knows are dropped. */
  function ownerSubscriptions(): StoredSubscription[] {
    return database
      .prepare(
        'SELECT * FROM push_subscriptions WHERE user_id IN (SELECT id FROM users WHERE is_owner = 1) ORDER BY created_at',
      )
      .all() as unknown as StoredSubscription[]
  }

  /**
   * Sends to every device of the owner; ones the push service no longer knows are dropped.
   * Says how each went, for "Send a test".
   */
  async function notifyOwner(
    texts: (stored: PushTexts) => { title: string; body: string },
  ): Promise<PushResult[]> {
    const results: PushResult[] = []
    const rows = ownerSubscriptions()

    for (const row of rows) {
      const message = texts(JSON.parse(row.texts) as PushTexts)

      try {
        await deliver(
          JSON.parse(row.subscription) as PushSubscription,
          JSON.stringify(message),
        )
        results.push({ device: row.device, ok: true })
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        results.push({ device: row.device, ok: false, status })
        if (status === 404 || status === 410) {
          database
            .prepare('DELETE FROM push_subscriptions WHERE endpoint = ?')
            .run(row.endpoint)
        }
      }
    }

    return results
  }

  onSecurityEvent(database, (event) => {
    void notifyOwner((texts) => ({
      title: texts.title,
      body: fillText(texts.kinds[event.kind] ?? '', {
        ...event.detail,
        name: event.username ?? '',
        from: event.detail.from === 'file' ? texts.fromFile : (event.detail.from ?? ''),
      }),
    }))
  })

  /** The key phones need to subscribe, and whether this phone is already subscribed. */
  app.get<{ Querystring: { endpoint?: string } }>('/api/push', (request, reply) => {
    const owner = context.installationOwner(request, reply)
    if (!owner) {
      return reply
    }
    const endpoint = request.query.endpoint
    const known =
      !!endpoint &&
      !!database.prepare('SELECT 1 FROM push_subscriptions WHERE endpoint = ?').get(endpoint)

    const devices: PushDevice[] = ownerSubscriptions().map((row) => ({
      endpoint: row.endpoint,
      device: row.device,
      createdAt: row.created_at,
    }))

    return reply.send({ publicKey: pushKeys(database).publicKey, subscribed: known, devices })
  })

  /**
   * Turn notifications on for a phone (or refresh its texts, e.g. after a language change).
   */
  app.post('/api/push/subscribe', (request, reply) => {
    const owner = context.installationOwner(request, reply)
    if (!owner) {
      return reply
    }
    const { subscription, texts } = (request.body ?? {}) as {
      subscription?: PushSubscription
      texts?: PushTexts
    }
    if (!subscription?.endpoint || !subscription.keys || !texts?.kinds) {
      return reply.code(400).send({ error: 'subscription' })
    }
    database
      .prepare(
        `INSERT INTO push_subscriptions (endpoint, user_id, subscription, texts, device, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id,
           subscription = excluded.subscription, texts = excluded.texts, device = excluded.device`,
      )
      .run(
        subscription.endpoint,
        owner.id,
        JSON.stringify(subscription),
        JSON.stringify(texts),
        context.deviceKey(request),
        context.now(),
      )

    return reply.send({ ok: true })
  })

  app.post('/api/push/unsubscribe', (request, reply) => {
    const owner = context.installationOwner(request, reply)
    if (!owner) {
      return reply
    }
    const { endpoint } = (request.body ?? {}) as { endpoint?: string }
    database.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint ?? '')

    return reply.send({ ok: true })
  })

  /** "Send a test": to every phone of the owner, so they can see it works. */
  app.post('/api/push/test', async (request, reply) => {
    if (!context.installationOwner(request, reply)) {
      return await reply
    }
    const results = await notifyOwner((texts) => ({ title: texts.title, body: texts.test }))

    return await reply.send(results)
  })
}
