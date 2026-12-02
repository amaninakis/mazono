import type { DatabaseSync } from 'node:sqlite'
import type { SecurityEvent, SecurityKind, SecuritySummary } from '../src/core/security.ts'
import { IMPORTANT_SECURITY } from '../src/core/security.ts'
import { readMeta, writeMeta } from './database.ts'

/*
 * What the installation owner should know about: new devices signing in, passwords changed or
 * reset, accounts blocked after wrong passwords, failed backups, a disk filling up. Shown in
 * Settings → Security; new ones put a dot on Settings, and important ones a note on the home
 * page.
 */

/** Kept for half a year, at most this many. */
const KEEP_DAYS = 180
const KEEP_COUNT = 500
const LIST_COUNT = 100
const SEEN_KEY = 'securitySeen'

type SecurityListener = (event: {
  kind: SecurityKind
  username?: string
  detail: Record<string, string>
}) => void

const listeners = new WeakMap<DatabaseSync, Set<SecurityListener>>()

/** Called for every new event of this database, e.g. to tell the owner's phone (push.ts). */
export function onSecurityEvent(database: DatabaseSync, listener: SecurityListener): void {
  const set = listeners.get(database) ?? new Set<SecurityListener>()
  set.add(listener)
  listeners.set(database, set)
}

export function logSecurity(
  database: DatabaseSync,
  event: { kind: SecurityKind; username?: string; detail?: Record<string, string> },
  now: number,
): void {
  database
    .prepare('INSERT INTO security_events (at, kind, username, detail) VALUES (?, ?, ?, ?)')
    .run(now, event.kind, event.username ?? null, JSON.stringify(event.detail ?? {}))
  database
    .prepare(
      `DELETE FROM security_events WHERE at < ? OR id <= (
         SELECT id FROM security_events ORDER BY id DESC LIMIT 1 OFFSET ?)`,
    )
    .run(now - KEEP_DAYS * 86_400_000, KEEP_COUNT)

  for (const listener of listeners.get(database) ?? []) {
    listener({ kind: event.kind, username: event.username, detail: event.detail ?? {} })
  }
}

/** Was there an event of this kind since `since`? (Not to repeat "disk low" every hour.) */
export function loggedSince(
  database: DatabaseSync,
  kind: SecurityKind,
  since: number,
): boolean {
  return !!database
    .prepare('SELECT 1 FROM security_events WHERE kind = ? AND at >= ?')
    .get(kind, since)
}

interface EventRow {
  id: number
  at: number
  kind: SecurityKind
  username: string | null
  detail: string
}

export function securityEvents(database: DatabaseSync): SecurityEvent[] {
  const seenAt = Number(readMeta(database, SEEN_KEY) ?? 0)
  const rows = database
    .prepare('SELECT * FROM security_events ORDER BY id DESC LIMIT ?')
    .all(LIST_COUNT) as unknown as EventRow[]

  return rows.map((row) => ({
    id: row.id,
    at: row.at,
    kind: row.kind,
    username: row.username ?? undefined,
    detail: JSON.parse(row.detail) as Record<string, string>,
    important: IMPORTANT_SECURITY.has(row.kind),
    unseen: row.at > seenAt,
  }))
}

/** How many events the owner has not looked at yet, and how many of those are important. */
export function securitySummary(database: DatabaseSync): SecuritySummary {
  const seenAt = Number(readMeta(database, SEEN_KEY) ?? 0)
  const rows = database
    .prepare('SELECT kind FROM security_events WHERE at > ?')
    .all(seenAt) as unknown as { kind: SecurityKind }[]

  return {
    unseen: rows.length,
    important: rows.filter((row) => IMPORTANT_SECURITY.has(row.kind)).length,
  }
}

export function markSecuritySeen(database: DatabaseSync, now: number): void {
  writeMeta(database, SEEN_KEY, String(now))
}

/**
 * Remembers the devices (browser and system, from the user agent) each account signed in
 * from. True when this one is new for the account.
 */
export function isNewDevice(database: DatabaseSync, userId: string, device: string): boolean {
  const added = database
    .prepare('INSERT OR IGNORE INTO known_devices (user_id, device) VALUES (?, ?)')
    .run(userId, device)

  return added.changes > 0
}
