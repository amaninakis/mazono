import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { DatabaseSync } from 'node:sqlite'
import type { PasskeyInfo } from '../src/core/syncFormat.ts'
import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'

/*
 * Passkeys: signing in with the phone's fingerprint, face or screen lock instead of typing the
 * password (WebAuthn, through @simplewebauthn/server). Only for signing in: an open app never
 * asks. A passkey belongs to the address the app is opened at, so it needs HTTPS (or
 * localhost) and stops working if the address changes; the password always still works.
 */

/** A challenge waits this long for the phone's answer. */
const CHALLENGE_MS = 5 * 60_000

interface PasskeyRow {
  id: string
  user_id: string
  public_key: string
  counter: number
  transports: string
  device: string
  created_at: number
  last_used: number | null
}

/** What app.ts lends this module: its database and its helpers for accounts and sessions. */
export interface PasskeyContext<
  User extends { id: string; username: string; disabled: number },
> {
  database: DatabaseSync
  now: () => number
  signedInUser: (request: FastifyRequest, reply: FastifyReply) => User | undefined
  userById: (id: string) => User | undefined
  startSession: (request: FastifyRequest, reply: FastifyReply, user: User) => void
  accountInfo: (user: User) => unknown
  deviceKey: (request: FastifyRequest) => string
  noteSignIn: (request: FastifyRequest, user: User) => void
  /** Wrong answers from one address are limited like wrong passwords. */
  blocked: (key: string) => boolean
  failed: (key: string) => void
  logged: (kind: 'passkey-added' | 'passkey-removed', user: User, device?: string) => void
}

/**
 * Where the app was opened: the browser's Origin, if it belongs to the host the request came
 * to. Proxies in front (Tailscale, Caddy) keep the host but may not say they use HTTPS, so
 * the Origin the browser signed is what is checked.
 */
function siteOf(request: FastifyRequest): { origin: string; rpID: string } | undefined {
  const origin = request.headers.origin
  if (typeof origin !== 'string') {
    return undefined
  }

  try {
    const url = new URL(origin)

    return url.hostname === request.hostname
      ? { origin: url.origin, rpID: url.hostname }
      : undefined
  } catch {
    return undefined
  }
}

/** Removes every passkey of an account (a new temporary password, or the account deleted). */
export function removePasskeys(database: DatabaseSync, userId: string): void {
  database.prepare('DELETE FROM passkeys WHERE user_id = ?').run(userId)
}

export function registerPasskeyRoutes<
  User extends { id: string; username: string; disabled: number },
>(app: FastifyInstance, context: PasskeyContext<User>): void {
  const { database, now } = context
  /** Challenges sent and not yet answered, by user (adding) or by a random id (signing in). */
  const challenges = new Map<string, { challenge: string; expires: number }>()

  function keepChallenge(key: string, challenge: string) {
    const time = now()
    for (const [old, entry] of challenges) {
      if (entry.expires < time) {
        challenges.delete(old)
      }
    }
    challenges.set(key, { challenge, expires: time + CHALLENGE_MS })
  }

  function takeChallenge(key: string): string | undefined {
    const entry = challenges.get(key)
    challenges.delete(key)

    return entry && entry.expires >= now() ? entry.challenge : undefined
  }

  function passkeysOf(userId: string): PasskeyRow[] {
    return database
      .prepare('SELECT * FROM passkeys WHERE user_id = ? ORDER BY created_at')
      .all(userId) as unknown as PasskeyRow[]
  }

  function listFor(userId: string): PasskeyInfo[] {
    return passkeysOf(userId).map((row) => ({
      id: row.id,
      device: row.device,
      createdAt: row.created_at,
      lastUsed: row.last_used ?? undefined,
    }))
  }

  app.get('/api/passkeys', async (request, reply) => {
    const user = context.signedInUser(request, reply)
    return user ? listFor(user.id) : await reply
  })

  /** Step 1 of adding a passkey: what the phone should create. */
  app.post('/api/passkeys/options', async (request, reply) => {
    const user = context.signedInUser(request, reply)
    if (!user) {
      return await reply
    }
    const site = siteOf(request)
    if (!site) {
      return await reply.code(400).send({ error: 'passkey-site' })
    }
    const options = await generateRegistrationOptions({
      rpName: 'Mazono',
      rpID: site.rpID,
      userName: user.username,
      userID: Buffer.from(user.id),
      attestationType: 'none',
      excludeCredentials: passkeysOf(user.id).map((row) => ({
        id: row.id,
        transports: JSON.parse(row.transports) as string[],
      })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
    })
    keepChallenge(`add|${user.id}`, options.challenge)

    return options
  })

  /** Step 2: the phone made it; check and keep its public key. */
  app.post('/api/passkeys', async (request, reply) => {
    const user = context.signedInUser(request, reply)
    if (!user) {
      return await reply
    }
    const site = siteOf(request)
    const challenge = takeChallenge(`add|${user.id}`)
    const response = (request.body as { response?: RegistrationResponseJSON } | undefined)
      ?.response
    if (!site || !challenge || !response) {
      return await reply.code(400).send({ error: 'passkey-failed' })
    }

    try {
      const result = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: site.origin,
        expectedRPID: site.rpID,
        requireUserVerification: false,
      })
      if (!result.verified) {
        return await reply.code(400).send({ error: 'passkey-failed' })
      }
      const { credential } = result.registrationInfo
      const device = context.deviceKey(request)
      database
        .prepare(
          'INSERT OR REPLACE INTO passkeys (id, user_id, public_key, counter, transports, device, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(
          credential.id,
          user.id,
          Buffer.from(credential.publicKey).toString('base64url'),
          credential.counter,
          JSON.stringify(credential.transports ?? []),
          device,
          now(),
        )
      context.logged('passkey-added', user, device)
    } catch {
      return await reply.code(400).send({ error: 'passkey-failed' })
    }

    return listFor(user.id)
  })

  app.post<{ Params: { id: string } }>('/api/passkeys/:id/remove', async (request, reply) => {
    const user = context.signedInUser(request, reply)
    if (!user) {
      return await reply
    }
    const removed = database
      .prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ?')
      .run(request.params.id, user.id)
    if (removed.changes) {
      context.logged('passkey-removed', user)
    }

    return listFor(user.id)
  })

  /**
   * Signing in, step 1: a challenge for any passkey of this site; the phone offers the ones it
   * has, so nobody types a username.
   */
  app.post('/api/passkey-login/options', async (request, reply) => {
    const site = siteOf(request)
    if (!site) {
      return await reply.code(400).send({ error: 'passkey-site' })
    }
    const options = await generateAuthenticationOptions({
      rpID: site.rpID,
      userVerification: 'preferred',
    })
    const challengeId = randomBytes(16).toString('base64url')
    keepChallenge(`login|${challengeId}`, options.challenge)

    return { challengeId, options }
  })

  /** Step 2: the phone signed the challenge with one of its passkeys. */
  app.post('/api/passkey-login', async (request, reply) => {
    const key = `passkey|${request.ip}`
    if (context.blocked(key)) {
      return await reply.code(429).send({ error: 'too-many-tries' })
    }
    const body = (request.body ?? {}) as {
      challengeId?: unknown
      response?: AuthenticationResponseJSON
    }
    const site = siteOf(request)
    const challenge =
      typeof body.challengeId === 'string'
        ? takeChallenge(`login|${body.challengeId}`)
        : undefined
    const row =
      body.response?.id &&
      (database.prepare('SELECT * FROM passkeys WHERE id = ?').get(body.response.id) as
        PasskeyRow | undefined)
    const user = row ? context.userById(row.user_id) : undefined
    if (!site || !challenge || !body.response || !row || !user || user.disabled) {
      context.failed(key)
      return await reply.code(401).send({ error: 'passkey-unknown' })
    }

    try {
      const result = await verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: challenge,
        expectedOrigin: site.origin,
        expectedRPID: site.rpID,
        requireUserVerification: false,
        credential: {
          id: row.id,
          publicKey: Buffer.from(row.public_key, 'base64url'),
          counter: row.counter,
          transports: JSON.parse(row.transports) as string[],
        },
      })
      if (!result.verified) {
        throw new Error('not verified')
      }
      database
        .prepare('UPDATE passkeys SET counter = ?, last_used = ? WHERE id = ?')
        .run(result.authenticationInfo.newCounter, now(), row.id)
    } catch {
      context.failed(key)
      return await reply.code(401).send({ error: 'passkey-failed' })
    }
    context.noteSignIn(request, user)
    context.startSession(request, reply, user)

    return context.accountInfo(user)
  })
}
