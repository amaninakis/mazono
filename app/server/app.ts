import type { FastifyReply, FastifyRequest } from 'fastify'
import type { DatabaseSync } from 'node:sqlite'
import type { PushSubscription } from 'web-push'
import type { Access, Role } from '../src/core/access.ts'
import type {
  AccountInfo,
  Member,
  ServerAccount,
  SignedInDevice,
  SyncRecord,
  SyncRequest,
  SyncResponse,
} from '../src/core/syncFormat.ts'
import type { AvailableUpdate } from './updates.ts'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import fastifyCookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import {
  cleanPermissions,
  PRESETS,
  readableTables,
  writableTables,
} from '../src/core/access.ts'
import { deviceName } from '../src/core/devices.ts'
import { passwordProblem } from '../src/core/passwords.ts'
import { isValidUsername, rowId, SYNC_TABLES } from '../src/core/syncFormat.ts'
import {
  hashPassword,
  hashToken,
  newSessionToken,
  SignInLimiter,
  verifyPassword,
} from './auth.ts'
import { registerBackupRoutes } from './backupRoutes.ts'
import { inTransaction, nextSeq } from './database.ts'
import { redeemOwnerReset } from './ownerReset.ts'
import { registerPasskeyRoutes, removePasskeys } from './passkeys.ts'
import { registerPushRoutes } from './push.ts'
import { dataGeneration } from './restore.ts'
import {
  isNewDevice,
  logSecurity,
  markSecuritySeen,
  securityEvents,
  securitySummary,
} from './security.ts'
import { isOwnNetwork, setupCodeMatches } from './setup.ts'

export const SESSION_COOKIE = 'mazono_session'
/**
 * What browsers may load and run on the app's pages: only its own files and calls to its own
 * server. Styles may be inline (the app sets sizes and colours on elements); icons and charts
 * use data: images.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')
/** Characters of a session's hash shown to its owner as its id (never the token itself). */
const SESSION_ID_LENGTH = 16
/** A device stays signed in for 90 days after it was last used. */
const SESSION_DAYS = 90
const DAY = 86_400_000
/** Records sent back per sync call; the device asks again while `more` is true. */
const PAGE_SIZE = 2000
/** Phone clocks within a minute of the server's are trusted as they are. */
const CLOCK_TOLERANCE = 60_000

/**
 * Whose "X-Forwarded-For" (the visitor's address) and "X-Forwarded-Proto" (https) to believe:
 * only proxies on this computer or a private network (Tailscale serve, Caddy, Docker). Anyone
 * else could make up an address on every try and get around the limit on wrong passwords.
 * TRUST_PROXY overrides it, e.g. the exact address of a proxy elsewhere.
 */
const TRUSTED_PROXIES = process.env.TRUST_PROXY ?? 'loopback, linklocal, uniquelocal'

export interface ServerOptions {
  database: DatabaseSync
  /** Folder with the built web app (dist); not served when missing (e.g. in tests). */
  staticDir?: string
  version?: string
  /**
   * Needed to create the administrator on a new server (see server/setup.ts). Always set by
   * main.ts while there are no accounts; tests leave it out.
   */
  setupCode?: string
  /** Called with the address the setup page was opened at, e.g. http://192.168.1.20:8080. */
  /** A newer Mazono release, when the daily check found one (server/updates.ts). */
  availableUpdate?: () => AvailableUpdate | undefined
  /** The setup page was opened at this address; `codeNeeded`: not from your own network. */
  onSetupOpened?: (address: string, codeNeeded: boolean) => void
  /** Called once the administrator has been created. */
  onSetUp?: () => void
  /** Where the daily backups are (Settings → Data, installation owner). */
  backupDir?: string
  /** For tests: instead of sending phone notifications. */
  sendPush?: (subscription: PushSubscription, payload: string) => Promise<void>
  /** For tests. */
  now?: () => number
}

interface UserRow {
  id: string
  username: string
  password_hash: string
  is_owner: number
  must_change_password: number
  disabled: number
  may_create_grove: number
  /** The name the person goes by in the app ("Ανδρέας"); empty when not given. */
  display_name?: string
}

interface MembershipRow {
  role: Role
  permissions: string
}

/** Records whose creator is shown ("logged by Giannis"); stamped by the server. */
const CREATED_BY_TABLES = new Set(['entries', 'extractions', 'transactions', 'stockMovements'])

const SYNC_TABLE_SET = new Set<string>(SYNC_TABLES)

export async function buildServer(options: ServerOptions) {
  const { database } = options
  const now = options.now ?? Date.now
  const limiter = new SignInLimiter()
  /**
   * Wrong passwords for one account from anywhere: someone with many addresses can still not
   * guess quickly. Higher than the per-address limit, so a person mistyping is never stopped
   * by it; devices already signed in keep working either way.
   */
  const accountLimiter = new SignInLimiter(30)
  const app = Fastify({ trustProxy: TRUSTED_PROXIES, bodyLimit: 20 * 1024 * 1024 })
  await app.register(fastifyCookie)

  /**
   * A change sent from a page at another address is refused, even when the browser sends the
   * cookie along (a site on a sibling address counts as the "same site" for cookies). Browsers
   * always say where a request comes from (Origin); requests without one (scripts) pass.
   */
  app.addHook('onRequest', async (request, reply) => {
    if (
      request.method === 'GET' ||
      request.method === 'HEAD' ||
      !request.url.startsWith('/api/')
    ) {
      return
    }
    const origin = request.headers.origin
    if (typeof origin !== 'string') {
      return
    }
    let hostname = ''
    try {
      hostname = new URL(origin).hostname
    } catch {
      // "null" or nonsense: not this app.
    }
    if (hostname !== request.hostname) {
      await reply.code(403).send({ error: 'origin' })
    }
  })

  app.addHook('onRequest', (request, reply, done) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin')
    reply.header('X-Frame-Options', 'DENY')
    reply.header('Content-Security-Policy', CONTENT_SECURITY_POLICY)
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)')
    // Only over HTTPS: tells browsers to keep using HTTPS for this address. A server reached
    // over plain http (a home network) never sends it, so it keeps working there.
    if (request.protocol === 'https') {
      reply.header('Strict-Transport-Security', 'max-age=31536000')
    }
    done()
  })

  /* ---------- helpers ---------- */

  function userCount(): number {
    return (database.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number })
      .count
  }

  function findUser(username: string): UserRow | undefined {
    return database.prepare('SELECT * FROM users WHERE username = ?').get(username) as
      UserRow | undefined
  }

  function accountInfo(user: UserRow): AccountInfo {
    const rows = database
      .prepare('SELECT farm_id AS id, role, permissions FROM memberships WHERE user_id = ?')
      .all(user.id) as unknown as (MembershipRow & { id: string })[]

    return {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name ?? '',
        isOwner: !!user.is_owner,
        mustChangePassword: !!user.must_change_password,
        mayCreateGrove: !!user.is_owner || !!user.may_create_grove,
      },
      farms: rows.map((row) => ({
        id: row.id,
        role: row.role,
        permissions: cleanPermissions(JSON.parse(row.permissions)),
      })),
      generation: dataGeneration(database),
      ...(user.is_owner ? { security: securitySummary(database) } : {}),
      // Only the installation owner can update the server, so only they are told.
      ...(user.is_owner && options.availableUpdate?.()
        ? { update: options.availableUpdate() }
        : {}),
    }
  }

  /** "Chrome · Android": stays the same when the browser updates, unlike the user agent. */
  function deviceKey(request: FastifyRequest): string {
    const { browser, system } = deviceName(String(request.headers['user-agent'] ?? ''))
    return [browser ?? '?', system ?? '?'].join(' · ')
  }

  /** Tells the owner when an account signs in from a kind of device it never used before. */
  function noteSignIn(request: FastifyRequest, user: UserRow) {
    const device = deviceKey(request)
    if (isNewDevice(database, user.id, device)) {
      logSecurity(
        database,
        {
          kind: 'new-device',
          username: user.username,
          detail: { device, address: request.ip },
        },
        now(),
      )
    }
  }

  /** Counts a wrong try; the moment it blocks the account, the owner is told. */
  function failTry(counter: SignInLimiter, key: string, username: string, address: string) {
    const wasBlocked = counter.isBlocked(key, now())
    counter.fail(key, now())
    if (username && !wasBlocked && counter.isBlocked(key, now())) {
      logSecurity(database, { kind: 'blocked', username, detail: { address } }, now())
    }
  }

  function membership(userId: string, farmId: string): Access | undefined {
    const row = database
      .prepare('SELECT role, permissions FROM memberships WHERE user_id = ? AND farm_id = ?')
      .get(userId, farmId) as MembershipRow | undefined

    return row
      ? { role: row.role, permissions: cleanPermissions(JSON.parse(row.permissions)) }
      : undefined
  }

  function startSession(request: FastifyRequest, reply: FastifyReply, user: UserRow) {
    const { token, hash } = newSessionToken()
    const time = now()
    // Housekeeping: sessions that ran out are of no use to anyone.
    database.prepare('DELETE FROM sessions WHERE expires_at < ?').run(time)
    database
      .prepare(
        'INSERT INTO sessions (token_hash, user_id, created_at, last_used, expires_at, device) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        hash,
        user.id,
        time,
        time,
        time + SESSION_DAYS * DAY,
        String(request.headers['user-agent'] ?? '').slice(0, 200),
      )
    reply.setCookie(SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: request.protocol === 'https',
      maxAge: SESSION_DAYS * 86_400,
    })
  }

  /** The signed-in user, or a 401 reply. Keeps the session alive while it is used. */
  function signedInUser(request: FastifyRequest, reply: FastifyReply): UserRow | undefined {
    const token = request.cookies[SESSION_COOKIE]
    const session =
      token &&
      (database
        .prepare('SELECT user_id, expires_at, last_used FROM sessions WHERE token_hash = ?')
        .get(hashToken(token)) as
        { user_id: string; expires_at: number; last_used: number } | undefined)
    const time = now()
    if (!session || session.expires_at < time) {
      void reply.code(401).send({ error: 'signed-out' })
      return undefined
    }
    const user = database
      .prepare('SELECT * FROM users WHERE id = ? AND disabled = 0')
      .get(session.user_id) as UserRow | undefined
    if (!user) {
      void reply.code(401).send({ error: 'signed-out' })
      return undefined
    }
    if (time - session.last_used > DAY) {
      database
        .prepare('UPDATE sessions SET last_used = ?, expires_at = ? WHERE token_hash = ?')
        .run(time, time + SESSION_DAYS * DAY, hashToken(token))
    }

    return user
  }

  function credentials(body: unknown): { username: string; password: string } | undefined {
    const { username, password } = (body ?? {}) as Record<string, unknown>
    if (typeof username !== 'string' || typeof password !== 'string') {
      return undefined
    }

    return { username: username.trim(), password }
  }

  /* ---------- accounts ---------- */

  /** No setup code from your own network (see server/setup.ts), nor once set up. */
  function setupCodeNeeded(request: { ip: string; host: string }): boolean {
    return (
      options.setupCode !== undefined &&
      userCount() === 0 &&
      !isOwnNetwork(request.ip, request.host)
    )
  }

  app.get('/api/status', (request, reply) => {
    const needsSetup = userCount() === 0
    const codeNeeded = setupCodeNeeded(request)
    if (needsSetup) {
      options.onSetupOpened?.(`${request.protocol}://${request.host}`, codeNeeded)
    }

    return reply.send({
      app: 'mazono',
      version: options.version ?? '',
      needsSetup,
      setupCodeNeeded: codeNeeded,
    })
  })

  /** Create the first account (the installation owner). Only while there are no accounts. */
  app.post('/api/setup', async (request, reply) => {
    if (options.setupCode !== undefined && setupCodeNeeded(request)) {
      const key = `setup|${request.ip}`
      if (limiter.isBlocked(key, now())) {
        return await reply.code(429).send({ error: 'too-many-tries' })
      }
      const typed = (request.body as { setupCode?: unknown } | undefined)?.setupCode
      if (!setupCodeMatches(typed, options.setupCode)) {
        limiter.fail(key, now())
        return await reply.code(403).send({ error: 'setup-code' })
      }
    }
    const given = credentials(request.body)
    if (!given || !isValidUsername(given.username)) {
      return await reply.code(400).send({ error: 'username' })
    }
    const setupProblem = passwordProblem(given.password, given.username)
    if (setupProblem) {
      return await reply.code(400).send({ error: setupProblem })
    }
    const passwordHash = await hashPassword(given.password)
    const user = inTransaction(database, () => {
      if (userCount() > 0) {
        return undefined
      }
      const id = randomUUID()
      database
        .prepare(
          'INSERT INTO users (id, username, password_hash, is_owner, created_at) VALUES (?, ?, ?, 1, ?)',
        )
        .run(id, given.username, passwordHash, now())

      return findUser(given.username)
    })
    if (!user) {
      return await reply.code(409).send({ error: 'already-set-up' })
    }
    options.onSetUp?.()
    isNewDevice(database, user.id, deviceKey(request))
    startSession(request, reply, user)

    return accountInfo(user)
  })

  app.post('/api/login', async (request, reply) => {
    const given = credentials(request.body)
    if (!given) {
      return await reply.code(400).send({ error: 'credentials' })
    }
    const accountKey = given.username.toLowerCase()
    const key = `${request.ip}|${accountKey}`
    if (limiter.isBlocked(key, now()) || accountLimiter.isBlocked(accountKey, now())) {
      return await reply.code(429).send({ error: 'too-many-tries' })
    }
    const user = findUser(given.username)
    const ok =
      !!user && !user.disabled && (await verifyPassword(given.password, user.password_hash))
    if (!ok || !user) {
      // Told to the owner only for accounts that exist, not for made-up names.
      failTry(limiter, key, user?.username ?? '', request.ip)
      failTry(accountLimiter, accountKey, user?.username ?? '', request.ip)

      return await reply.code(401).send({ error: 'wrong-credentials' })
    }
    limiter.succeed(key)
    accountLimiter.succeed(accountKey)
    noteSignIn(request, user)
    startSession(request, reply, user)

    return accountInfo(user)
  })

  app.post('/api/logout', (request, reply) => {
    const token = request.cookies[SESSION_COOKIE]
    if (token) {
      database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
    }

    return reply.clearCookie(SESSION_COOKIE, { path: '/' }).send({ ok: true })
  })

  app.get('/api/me', async (request, reply) => {
    const user = signedInUser(request, reply)
    return user ? accountInfo(user) : await reply
  })

  /** Sets the name this person goes by in the app (shown in the greeting), or clears it. */
  app.post<{ Body: { name?: unknown } }>('/api/me/name', async (request, reply) => {
    const user = signedInUser(request, reply)
    if (!user) {
      return await reply
    }
    const name = cleanDisplayName(request.body?.name)
    if (name == null) {
      return await reply.code(400).send({ error: 'name' })
    }
    database.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(name, user.id)

    return accountInfo({ ...user, display_name: name })
  })

  /** The devices signed in to this account, most recently used first. */
  app.get('/api/sessions', async (request, reply) => {
    const user = signedInUser(request, reply)
    if (!user) {
      return await reply
    }
    const currentHash = hashToken(request.cookies[SESSION_COOKIE] ?? '')
    const rows = database
      .prepare(
        'SELECT token_hash, device, created_at, last_used FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_used DESC',
      )
      .all(user.id, now()) as unknown as {
      token_hash: string
      device: string | null
      created_at: number
      last_used: number
    }[]
    const devices: SignedInDevice[] = rows.map((row) => ({
      id: row.token_hash.slice(0, SESSION_ID_LENGTH),
      device: row.device ?? '',
      signedInAt: row.created_at,
      lastUsed: row.last_used,
      current: row.token_hash === currentHash,
    }))

    return devices
  })

  /** Signs one of this account's devices out (it has to sign in again). */
  app.post<{ Params: { id: string } }>(
    '/api/sessions/:id/sign-out',
    async (request, reply) => {
      const user = signedInUser(request, reply)
      if (!user) {
        return await reply
      }
      const { id } = request.params
      if (!/^[0-9a-f]+$/.test(id) || id.length !== SESSION_ID_LENGTH) {
        return await reply.code(400).send({ error: 'session' })
      }
      database
        .prepare('DELETE FROM sessions WHERE user_id = ? AND substr(token_hash, 1, ?) = ?')
        .run(user.id, SESSION_ID_LENGTH, id)

      return await reply.send({ ok: true })
    },
  )

  app.post('/api/password', async (request, reply) => {
    const user = signedInUser(request, reply)
    if (!user) {
      return await reply
    }
    const { current, next } = (request.body ?? {}) as Record<string, unknown>
    if (typeof current !== 'string' || typeof next !== 'string') {
      return await reply.code(400).send({ error: 'password' })
    }
    if (!(await verifyPassword(current, user.password_hash))) {
      return await reply.code(403).send({ error: 'wrong-password' })
    }
    const nextProblem = passwordProblem(next, user.username)
    if (nextProblem) {
      return await reply.code(400).send({ error: nextProblem })
    }
    database
      .prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?')
      .run(await hashPassword(next), user.id)
    // A new password signs out every other device: someone who knew the old one is out.
    database
      .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
      .run(user.id, hashToken(request.cookies[SESSION_COOKIE] ?? ''))
    // A first password after a temporary one is expected; only real changes are worth noting.
    if (!user.must_change_password) {
      logSecurity(database, { kind: 'password-changed', username: user.username }, now())
    }

    return accountInfo({ ...user, must_change_password: 0 })
  })

  /**
   * The installation owner forgot their password: with the code printed by `reset-owner` on
   * the server they choose a new one, every device is signed out, and this one is signed in.
   */
  app.post('/api/owner-reset', async (request, reply) => {
    const key = `owner-reset|${request.ip}`
    if (limiter.isBlocked(key, now())) {
      return await reply.code(429).send({ error: 'too-many-tries' })
    }
    const { code, password } = (request.body ?? {}) as Record<string, unknown>
    const owner = database.prepare('SELECT * FROM users WHERE is_owner = 1').get() as
      UserRow | undefined
    if (!owner || typeof password !== 'string') {
      return await reply.code(400).send({ error: 'password' })
    }
    const problem = passwordProblem(password, owner.username)
    if (problem) {
      return await reply.code(400).send({ error: problem })
    }
    const check = redeemOwnerReset(database, code, now())
    if (check !== 'ok') {
      failTry(limiter, key, owner.username, request.ip)

      return await reply
        .code(403)
        .send({ error: check === 'none' ? 'reset-none' : 'reset-code' })
    }
    limiter.succeed(key)
    database
      .prepare(
        'UPDATE users SET password_hash = ?, must_change_password = 0, disabled = 0 WHERE id = ?',
      )
      .run(await hashPassword(password), owner.id)
    database.prepare('DELETE FROM sessions WHERE user_id = ?').run(owner.id)
    removePasskeys(database, owner.id)
    logSecurity(
      database,
      { kind: 'owner-reset', username: owner.username, detail: { address: request.ip } },
      now(),
    )
    isNewDevice(database, owner.id, deviceKey(request))
    startSession(request, reply, owner)

    return accountInfo({ ...owner, must_change_password: 0 })
  })

  /* ---------- sync ---------- */

  /** May this user sync this farm? The owner may also create a new farm by syncing it. */
  /**
   * This user's access to the farm. The installation owner, or someone the owner allowed to
   * start their own grove, creates a new farm by syncing it (and becomes its administrator).
   */
  function accessForSync(user: UserRow, farmId: string): Access | undefined {
    const existing = membership(user.id, farmId)
    if (existing) {
      return existing
    }
    const farmExists = database.prepare('SELECT 1 FROM farms WHERE id = ?').get(farmId)
    if (farmExists || (!user.is_owner && !user.may_create_grove)) {
      return undefined
    }
    database
      .prepare('INSERT INTO farms (id, created_by, created_at) VALUES (?, ?, ?)')
      .run(farmId, user.id, now())
    database
      .prepare(
        "INSERT INTO memberships (user_id, farm_id, role, permissions) VALUES (?, ?, 'admin', '{}')",
      )
      .run(user.id, farmId)
    // One grove of their own; the owner may create as many as they like.
    database.prepare('UPDATE users SET may_create_grove = 0 WHERE id = ?').run(user.id)

    return { role: 'admin', permissions: cleanPermissions({}) }
  }

  function isValidChange(change: SyncRecord, farmId: string): boolean {
    if (!SYNC_TABLE_SET.has(change.table) || typeof change.id !== 'string' || !change.id) {
      return false
    }
    const data = change.data
    if (!data || typeof data !== 'object' || typeof change.updatedAt !== 'number') {
      return false
    }
    const owner = change.table === 'farms' ? data.id : data.farmId

    return owner === farmId && rowId(change.table, data) === change.id
  }

  app.post('/api/sync', async (request, reply) => {
    const user = signedInUser(request, reply)
    if (!user) {
      return await reply
    }
    const body = request.body as SyncRequest
    if (!body || typeof body.farmId !== 'string' || !Array.isArray(body.changes)) {
      return await reply.code(400).send({ error: 'sync-request' })
    }
    const { farmId } = body
    const time = now()
    // Correct a phone clock that is off, so its changes order correctly against others.
    const offset =
      typeof body.clientNow === 'number' && Math.abs(time - body.clientNow) > CLOCK_TOLERANCE
        ? time - body.clientNow
        : 0

    if (user.must_change_password) {
      return await reply.code(403).send({ error: 'change-password' })
    }

    const result = inTransaction(database, () => {
      const access = accessForSync(user, farmId)
      if (!access) {
        return undefined
      }
      const readable = readableTables(access)
      const writable = writableTables(access)
      const refused: SyncRecord[] = []
      const find = database.prepare(
        'SELECT data, updated_at FROM records WHERE farm_id = ? AND tbl = ? AND id = ?',
      )
      const save = database.prepare(
        `INSERT INTO records (farm_id, tbl, id, data, updated_at, seq) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (farm_id, tbl, id) DO UPDATE SET data = excluded.data,
           updated_at = excluded.updated_at, seq = excluded.seq`,
      )

      for (const change of body.changes) {
        if (!isValidChange(change, farmId)) {
          continue
        }
        const updatedAt = Math.min(change.updatedAt + offset, time)
        const existing = find.get(farmId, change.table, change.id) as
          { data: string; updated_at: number } | undefined
        if (!writable.has(change.table)) {
          // Not allowed to change this: send the server's version back (if they may see it).
          if (existing && readable.has(change.table)) {
            refused.push({
              table: change.table,
              id: change.id,
              data: JSON.parse(existing.data) as Record<string, unknown>,
              updatedAt: existing.updated_at,
            })
          }
          continue
        }
        if (existing && existing.updated_at > updatedAt) {
          // The server has a newer version: keep it and send it back.
          refused.push({
            table: change.table,
            id: change.id,
            data: JSON.parse(existing.data) as Record<string, unknown>,
            updatedAt: existing.updated_at,
          })
          continue
        }
        const data: Record<string, unknown> = { ...change.data, updatedAt }
        if (CREATED_BY_TABLES.has(change.table)) {
          // Who logged it: set by the server when the record first arrives, kept after that.
          data.createdBy = existing
            ? (JSON.parse(existing.data) as { createdBy?: string }).createdBy
            : user.username
        }
        save.run(
          farmId,
          change.table,
          change.id,
          JSON.stringify(data),
          updatedAt,
          nextSeq(database),
        )
      }

      const since = Number(body.since) || 0
      const tables = [...readable]
      const rows = database
        .prepare(
          `SELECT tbl, id, data, updated_at, seq FROM records
           WHERE farm_id = ? AND seq > ? AND tbl IN (${tables.map(() => '?').join(', ')})
           ORDER BY seq LIMIT ?`,
        )
        .all(farmId, since, ...tables, PAGE_SIZE + 1) as {
        tbl: SyncRecord['table']
        id: string
        data: string
        updated_at: number
        seq: number
      }[]
      const more = rows.length > PAGE_SIZE
      const page = rows.slice(0, PAGE_SIZE)
      const response: SyncResponse = {
        seq: page.at(-1)?.seq ?? since,
        more,
        records: [
          ...page.map((row) => ({
            table: row.tbl,
            id: row.id,
            data: JSON.parse(row.data) as Record<string, unknown>,
            updatedAt: row.updated_at,
          })),
          ...refused,
        ],
      }

      return response
    })

    return await (result ?? reply.code(403).send({ error: 'not-a-member' }))
  })

  /* ---------- members of a grove (for its administrators) ---------- */

  interface MemberParams {
    farmId: string
    userId: string
  }

  /** The signed-in user if they administer this grove, else a 401/403 reply. */
  function groveAdmin(
    request: FastifyRequest<{ Params: { farmId: string } }>,
    reply: FastifyReply,
  ) {
    const user = signedInUser(request, reply)
    if (!user) {
      return undefined
    }
    if (membership(user.id, request.params.farmId)?.role !== 'admin') {
      void reply.code(403).send({ error: 'not-an-admin' })
      return undefined
    }

    return user
  }

  function members(farmId: string): Member[] {
    const rows = database
      .prepare(
        `SELECT u.id, u.username, u.is_owner, u.must_change_password, m.role, m.permissions
         FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.farm_id = ? ORDER BY m.role, u.username COLLATE NOCASE`,
      )
      .all(farmId) as unknown as (MembershipRow & {
      id: string
      username: string
      is_owner: number
      must_change_password: number
    })[]

    return rows.map((row) => ({
      userId: row.id,
      username: row.username,
      role: row.role,
      permissions: cleanPermissions(JSON.parse(row.permissions)),
      isOwner: !!row.is_owner,
      mustChangePassword: !!row.must_change_password,
    }))
  }

  function adminCount(farmId: string): number {
    return (
      database
        .prepare(
          "SELECT COUNT(*) AS count FROM memberships WHERE farm_id = ? AND role = 'admin'",
        )
        .get(farmId) as { count: number }
    ).count
  }

  function memberRole(body: unknown): { role: Role; permissions: string } {
    const given = (body ?? {}) as { role?: unknown; permissions?: unknown }
    const role: Role = given.role === 'admin' ? 'admin' : 'user'
    const permissions = cleanPermissions(given.permissions ?? PRESETS.worker)

    return { role, permissions: JSON.stringify(permissions) }
  }

  app.get<{ Params: { farmId: string } }>('/api/farms/:farmId/members', (request, reply) => {
    return groveAdmin(request, reply) ? reply.send(members(request.params.farmId)) : reply
  })

  /**
   * Add someone with a temporary password they must change at first sign-in. With `ownGrove`
   * (installation owner only) they are not added here but may start a grove of their own.
   */
  app.post<{ Params: { farmId: string } }>(
    '/api/farms/:farmId/members',
    async (request, reply) => {
      const admin = groveAdmin(request, reply)
      if (!admin) {
        return await reply
      }
      const { farmId } = request.params
      const body = (request.body ?? {}) as Record<string, unknown>
      const username = typeof body.username === 'string' ? body.username.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      const ownGrove = body.ownGrove === true
      if (!isValidUsername(username)) {
        return await reply.code(400).send({ error: 'username' })
      }
      if (ownGrove && !admin.is_owner) {
        return await reply.code(403).send({ error: 'owner-only' })
      }
      const { role, permissions } = memberRole(body)
      const existing = findUser(username)
      if (existing) {
        // Only the installation owner may add someone who already has an account elsewhere.
        if (!admin.is_owner || ownGrove) {
          return await reply.code(409).send({ error: 'username-taken' })
        }
        if (membership(existing.id, farmId)) {
          return await reply.code(409).send({ error: 'already-member' })
        }
        database
          .prepare(
            `INSERT INTO memberships (user_id, farm_id, role, permissions) VALUES (?, ?, ?, ?)
             ON CONFLICT (user_id, farm_id) DO UPDATE SET role = excluded.role,
               permissions = excluded.permissions`,
          )
          .run(existing.id, farmId, role, permissions)

        // Their password stays as it is: the admin must not hand out a temporary one.
        return await reply.send({ members: members(farmId), existingAccount: true })
      }
      const newProblem = passwordProblem(password, username)
      if (newProblem) {
        return await reply.code(400).send({ error: newProblem })
      }
      const id = randomUUID()
      const passwordHash = await hashPassword(password)
      inTransaction(database, () => {
        database
          .prepare(
            `INSERT INTO users (id, username, password_hash, must_change_password, may_create_grove, created_at)
             VALUES (?, ?, ?, 1, ?, ?)`,
          )
          .run(id, username, passwordHash, ownGrove ? 1 : 0, now())
        if (!ownGrove) {
          database
            .prepare(
              'INSERT INTO memberships (user_id, farm_id, role, permissions) VALUES (?, ?, ?, ?)',
            )
            .run(id, farmId, role, permissions)
        }
      })

      return await reply.send({ members: members(farmId), existingAccount: false })
    },
  )

  /** Change someone's role or permissions. The last administrator stays an administrator. */
  app.post<{ Params: MemberParams }>(
    '/api/farms/:farmId/members/:userId',
    (request, reply) => {
      if (!groveAdmin(request, reply)) {
        return reply
      }
      const { farmId, userId } = request.params
      const target = members(farmId).find((member) => member.userId === userId)
      if (!target) {
        return reply.code(404).send({ error: 'not-a-member' })
      }
      const { role, permissions } = memberRole(request.body)
      if (target.isOwner && role !== 'admin') {
        return reply.code(409).send({ error: 'owner-stays-admin' })
      }
      if (target.role === 'admin' && role !== 'admin' && adminCount(farmId) <= 1) {
        return reply.code(409).send({ error: 'last-admin' })
      }
      database
        .prepare(
          'UPDATE memberships SET role = ?, permissions = ? WHERE user_id = ? AND farm_id = ?',
        )
        .run(role, permissions, userId, farmId)

      return reply.send(members(farmId))
    },
  )

  /** A new temporary password (to change at the next sign-in); signs them out everywhere. */
  app.post<{ Params: MemberParams }>(
    '/api/farms/:farmId/members/:userId/password',
    async (request, reply) => {
      const admin = groveAdmin(request, reply)
      if (!admin) {
        return await reply
      }
      const { farmId, userId } = request.params
      const target = members(farmId).find((member) => member.userId === userId)
      if (!target || target.isOwner || userId === admin.id) {
        return await reply.code(403).send({ error: 'not-allowed' })
      }
      // Someone in groves this admin does not run: only the installation owner may.
      const elsewhere = database
        .prepare(
          `SELECT 1 FROM memberships m WHERE m.user_id = ? AND NOT EXISTS (
             SELECT 1 FROM memberships a WHERE a.user_id = ? AND a.farm_id = m.farm_id AND a.role = 'admin')`,
        )
        .get(userId, admin.id)
      if (elsewhere && !admin.is_owner) {
        return await reply.code(403).send({ error: 'not-allowed' })
      }
      const { password } = (request.body ?? {}) as { password?: unknown }
      const resetProblem =
        typeof password === 'string' ? passwordProblem(password) : 'password-short'
      if (typeof password !== 'string' || resetProblem) {
        return await reply.code(400).send({ error: resetProblem })
      }
      const passwordHash = await hashPassword(password)
      database
        .prepare('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?')
        .run(passwordHash, userId)
      database.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
      // A lost or stolen phone keeps no way in: its passkey goes with the old password.
      removePasskeys(database, userId)
      logSecurity(
        database,
        { kind: 'password-reset', username: target.username, detail: { by: admin.username } },
        now(),
      )

      return await reply.send(members(farmId))
    },
  )

  /**
   * Remove someone from the grove. If it was their last grove their account is deleted too;
   * what they logged stays, with their name.
   */
  app.post<{ Params: MemberParams }>(
    '/api/farms/:farmId/members/:userId/remove',
    (request, reply) => {
      if (!groveAdmin(request, reply)) {
        return reply
      }
      const { farmId, userId } = request.params
      const target = members(farmId).find((member) => member.userId === userId)
      if (!target) {
        return reply.code(404).send({ error: 'not-a-member' })
      }
      if (target.isOwner) {
        return reply.code(409).send({ error: 'owner-stays-admin' })
      }
      if (target.role === 'admin' && adminCount(farmId) <= 1) {
        return reply.code(409).send({ error: 'last-admin' })
      }
      inTransaction(database, () => {
        database
          .prepare('DELETE FROM memberships WHERE user_id = ? AND farm_id = ?')
          .run(userId, farmId)
        // Out of their last grove: the account goes too, so the username is free again.
        if (groveCount(userId) === 0) {
          deleteUser(userId)
        }
      })

      return reply.send(members(farmId))
    },
  )

  /** Tables whose rows count as "data you entered"; the rest are defaults from setup. */
  const DATA_TABLES = [
    'fields',
    'entries',
    'extractions',
    'transactions',
    'stockMovements',
    'mills',
  ]

  /**
   * Remove a grove that holds no data (e.g. one created by mistake). Only its administrator
   * can, and never a grove with fields, work, productions, money or oil movements in it.
   */
  app.post<{ Params: { farmId: string } }>('/api/farms/:farmId/remove', (request, reply) => {
    const user = signedInUser(request, reply)
    if (!user) {
      return reply
    }
    const { farmId } = request.params
    const membership = database
      .prepare('SELECT role FROM memberships WHERE user_id = ? AND farm_id = ?')
      .get(user.id, farmId) as { role: string } | undefined
    if (membership?.role !== 'admin') {
      return reply.code(403).send({ error: 'not-a-member' })
    }
    const rows = database
      .prepare(
        `SELECT data FROM records WHERE farm_id = ? AND tbl IN (${DATA_TABLES.map(() => '?').join(', ')})`,
      )
      .all(farmId, ...DATA_TABLES) as { data: string }[]
    const hasData = rows.some(
      (row) => !(JSON.parse(row.data) as { deletedAt?: number }).deletedAt,
    )
    if (hasData) {
      return reply.code(409).send({ error: 'not-empty' })
    }
    inTransaction(database, () => deleteGrove(farmId))

    return reply.send({ ok: true })
  })

  /* ---------- the installation owner: every account, to help people ---------- */

  function groveCount(userId: string): number {
    return (
      database
        .prepare('SELECT COUNT(*) AS count FROM memberships WHERE user_id = ?')
        .get(userId) as { count: number }
    ).count
  }

  function deleteUser(userId: string) {
    database.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
    removePasskeys(database, userId)
    database.prepare('DELETE FROM known_devices WHERE user_id = ?').run(userId)
    database.prepare('DELETE FROM memberships WHERE user_id = ?').run(userId)
    database.prepare('DELETE FROM users WHERE id = ? AND is_owner = 0').run(userId)
  }

  function deleteGrove(farmId: string) {
    database.prepare('DELETE FROM records WHERE farm_id = ?').run(farmId)
    database.prepare('DELETE FROM memberships WHERE farm_id = ?').run(farmId)
    database.prepare('DELETE FROM farms WHERE id = ?').run(farmId)
  }

  /** The signed-in installation owner, else a 401/403 reply. */
  function installationOwner(request: FastifyRequest, reply: FastifyReply) {
    const user = signedInUser(request, reply)
    if (!user) {
      return undefined
    }
    if (!user.is_owner) {
      void reply.code(403).send({ error: 'not-allowed' })
      return undefined
    }

    return user
  }

  function groveName(farmId: string): string | undefined {
    const row = database
      .prepare("SELECT data FROM records WHERE farm_id = ? AND tbl = 'farms' AND id = ?")
      .get(farmId, farmId) as { data: string } | undefined

    return row ? (JSON.parse(row.data) as { name?: string }).name : undefined
  }

  function serverAccounts(owner: UserRow): ServerAccount[] {
    const users = database
      .prepare(
        `SELECT u.id, u.username, u.is_owner, u.must_change_password, u.may_create_grove,
                u.created_at, (SELECT MAX(last_used) FROM sessions s WHERE s.user_id = u.id) AS last_active
         FROM users u ORDER BY u.is_owner DESC, u.username COLLATE NOCASE`,
      )
      .all() as unknown as {
      id: string
      username: string
      is_owner: number
      must_change_password: number
      may_create_grove: number
      created_at: number
      last_active: number | null
    }[]
    const groves = database
      .prepare(
        `SELECT m.user_id, m.farm_id, m.role,
                (SELECT COUNT(*) FROM memberships p WHERE p.farm_id = m.farm_id) AS people,
                (SELECT COUNT(*) FROM memberships a WHERE a.farm_id = m.farm_id AND a.role = 'admin') AS admins,
                EXISTS (SELECT 1 FROM memberships o WHERE o.farm_id = m.farm_id AND o.user_id = ?) AS shared
         FROM memberships m`,
      )
      .all(owner.id) as unknown as {
      user_id: string
      farm_id: string
      role: Role
      people: number
      admins: number
      shared: number
    }[]

    return users.map((user) => ({
      userId: user.id,
      username: user.username,
      isOwner: !!user.is_owner,
      mustChangePassword: !!user.must_change_password,
      waitingForGrove: !!user.may_create_grove,
      createdAt: user.created_at,
      lastActive: user.last_active,
      groves: groves
        .filter((grove) => grove.user_id === user.id)
        .map((grove) => ({
          farmId: grove.farm_id,
          role: grove.role,
          people: grove.people,
          admins: grove.admins,
          ...(grove.shared ? { name: groveName(grove.farm_id) } : {}),
        })),
    }))
  }

  app.get('/api/accounts', (request, reply) => {
    const owner = installationOwner(request, reply)
    return owner ? reply.send(serverAccounts(owner)) : reply
  })

  /** Settings → Security: what happened lately (installation owner only). */
  app.get('/api/security', (request, reply) => {
    const owner = installationOwner(request, reply)
    return owner ? reply.send(securityEvents(database)) : reply
  })

  /** The owner looked at the list: the dot on Settings goes away. */
  app.post('/api/security/seen', (request, reply) => {
    const owner = installationOwner(request, reply)
    if (!owner) {
      return reply
    }
    markSecuritySeen(database, now())

    return reply.send(securitySummary(database))
  })

  /** The owner gives anyone a new temporary password; signs them out everywhere. */
  app.post<{ Params: { userId: string } }>(
    '/api/accounts/:userId/password',
    async (request, reply) => {
      const owner = installationOwner(request, reply)
      if (!owner) {
        return await reply
      }
      const { userId } = request.params
      if (userId === owner.id) {
        return await reply.code(403).send({ error: 'not-allowed' })
      }
      const { password } = (request.body ?? {}) as { password?: unknown }
      const resetProblem =
        typeof password === 'string' ? passwordProblem(password) : 'password-short'
      if (typeof password !== 'string' || resetProblem) {
        return await reply.code(400).send({ error: resetProblem })
      }
      const passwordHash = await hashPassword(password)
      const changed = database
        .prepare('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?')
        .run(passwordHash, userId)
      if (!changed.changes) {
        return await reply.code(404).send({ error: 'not-found' })
      }
      database.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
      removePasskeys(database, userId)
      const target = database
        .prepare('SELECT username FROM users WHERE id = ?')
        .get(userId) as { username: string } | undefined
      logSecurity(
        database,
        { kind: 'password-reset', username: target?.username, detail: { by: owner.username } },
        now(),
      )

      return await reply.send(serverAccounts(owner))
    },
  )

  /**
   * The owner deletes an account. Groves where nobody else is left are deleted with all their
   * data; an account that is the only administrator of a grove others still use is refused.
   */
  app.post<{ Params: { userId: string } }>(
    '/api/accounts/:userId/remove',
    (request, reply) => {
      const owner = installationOwner(request, reply)
      if (!owner) {
        return reply
      }
      const { userId } = request.params
      const account = serverAccounts(owner).find((entry) => entry.userId === userId)
      if (!account) {
        return reply.code(404).send({ error: 'not-found' })
      }
      if (account.isOwner) {
        return reply.code(403).send({ error: 'not-allowed' })
      }
      const leftWithoutAdmin = account.groves.some(
        (grove) => grove.role === 'admin' && grove.people > 1 && grove.admins <= 1,
      )
      if (leftWithoutAdmin) {
        return reply.code(409).send({ error: 'only-admin' })
      }
      inTransaction(database, () => {
        for (const grove of account.groves) {
          if (grove.people <= 1) {
            deleteGrove(grove.farmId)
          }
        }
        deleteUser(userId)
      })

      return reply.send(serverAccounts(owner))
    },
  )

  registerPasskeyRoutes(app, {
    database,
    now,
    signedInUser,
    userById: (id) =>
      database.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined,
    startSession,
    accountInfo,
    deviceKey,
    noteSignIn,
    blocked: (key) => limiter.isBlocked(key, now()),
    failed: (key) => limiter.fail(key, now()),
    logged: (kind, user, device) =>
      logSecurity(
        database,
        { kind, username: user.username, detail: device ? { device } : {} },
        now(),
      ),
  })

  registerPushRoutes(app, {
    database,
    now,
    installationOwner,
    deviceKey,
    send: options.sendPush,
  })

  if (options.backupDir) {
    registerBackupRoutes(app, {
      database,
      backupDir: options.backupDir,
      now,
      installationOwner,
      restored: (from) =>
        logSecurity(database, { kind: 'backup-restored', detail: { from } }, now()),
    })
  }

  app.all(
    '/api/*',
    async (_request, reply) => await reply.code(404).send({ error: 'not-found' }),
  )

  /* ---------- the web app ---------- */

  const staticDir = options.staticDir
  if (staticDir && existsSync(join(staticDir, 'index.html'))) {
    await app.register(fastifyStatic, {
      root: staticDir,
      wildcard: false,
      setHeaders(response, path) {
        if (/(?:sw\.js|registerSW\.js|manifest\.webmanifest|index\.html)$/.test(path)) {
          response.header('Cache-Control', 'no-cache')
        } else if (path.includes('/assets/')) {
          response.header('Cache-Control', 'public, max-age=31536000, immutable')
        }
      },
    })
    // Single-page app: any other path loads the app.
    app.setNotFoundHandler(
      async (_request, reply) =>
        await reply.header('Cache-Control', 'no-cache').sendFile('index.html'),
    )
  }

  return await app
}

/**
 * A display name as typed: trimmed, no control characters, at most 60 letters; null if not
 * text.
 */
export function cleanDisplayName(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const cleaned = value
    .replaceAll(/[\p{Cc}\p{Cf}]/gu, '')
    .replaceAll(/\s+/g, ' ')
    .trim()

  return [...cleaned].length > 60 ? null : cleaned
}
