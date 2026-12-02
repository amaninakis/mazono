import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { inTransaction, readMeta, writeMeta } from './database.ts'

/*
 * Putting the whole server back to a backup: every grove and every account as they were then.
 * Used from Settings → Data (installation owner) and by `restore-backup` on the server.
 *
 * The backup's rows are copied into the open database (not by swapping the file), column by
 * column, so a backup from an older version (fewer columns or tables) restores too. Everyone
 * is signed out, and the data "generation" changes: phones see it on their next sync, drop
 * what they hold (also changes not sent yet) and load the restored data, instead of sending
 * newer records back and undoing the restore.
 */

/** Copied from the backup, in this order. Sessions are never restored: everyone signs in. */
const TABLES = [
  'users',
  'farms',
  'memberships',
  'records',
  'known_devices',
  'passkeys',
  'security_events',
]

export const GENERATION_KEY = 'generation'

/** The data generation, made on first use. Phones compare it with the one they last saw. */
export function dataGeneration(database: DatabaseSync): string {
  let generation = readMeta(database, GENERATION_KEY)
  if (!generation) {
    generation = randomUUID()
    writeMeta(database, GENERATION_KEY, generation)
  }

  return generation
}

export interface BackupCheck {
  ok: boolean
  /** Why it cannot be restored: not a Mazono backup, or one without an owner. */
  reason?: 'not-a-backup' | 'no-owner'
  accounts?: number
  groves?: number
}

function columnsOf(database: DatabaseSync, schema: string, table: string): string[] {
  const rows = database.prepare(`PRAGMA ${schema}.table_info(${table})`).all() as {
    name: string
  }[]

  return rows.map((row) => row.name)
}

function hasTable(database: DatabaseSync, schema: string, table: string): boolean {
  return !!database
    .prepare(`SELECT 1 FROM ${schema}.sqlite_master WHERE type = 'table' AND name = ?`)
    .get(table)
}

function attach(database: DatabaseSync, path: string) {
  database.prepare('ATTACH DATABASE ? AS backup').run(path)
}

function detach(database: DatabaseSync) {
  database.exec('DETACH DATABASE backup')
}

/** Is this file a Mazono backup that can be restored, and what is in it? */
export function checkBackup(database: DatabaseSync, path: string): BackupCheck {
  try {
    attach(database, path)
  } catch {
    return { ok: false, reason: 'not-a-backup' }
  }

  try {
    if (!['users', 'farms', 'records'].every((table) => hasTable(database, 'backup', table))) {
      return { ok: false, reason: 'not-a-backup' }
    }
    const owners = database
      .prepare('SELECT COUNT(*) AS count FROM backup.users WHERE is_owner = 1')
      .get() as { count: number }
    if (!owners.count) {
      return { ok: false, reason: 'no-owner' }
    }
    const accounts = database.prepare('SELECT COUNT(*) AS count FROM backup.users').get() as {
      count: number
    }
    const groves = database.prepare('SELECT COUNT(*) AS count FROM backup.farms').get() as {
      count: number
    }

    return { ok: true, accounts: accounts.count, groves: groves.count }
  } catch {
    return { ok: false, reason: 'not-a-backup' }
  } finally {
    detach(database)
  }
}

/**
 * Replaces everything with the backup at `path` (check it first with checkBackup). Returns
 * the new data generation.
 */
export function restoreBackup(database: DatabaseSync, path: string): string {
  attach(database, path)

  try {
    return inTransaction(database, () => {
      for (const table of TABLES) {
        database.exec(`DELETE FROM main.${table}`)
        if (!hasTable(database, 'backup', table)) {
          continue
        }
        const theirs = new Set(columnsOf(database, 'backup', table))
        const shared = columnsOf(database, 'main', table).filter((column) =>
          theirs.has(column),
        )
        const list = shared.join(', ')
        database.exec(
          `INSERT INTO main.${table} (${list}) SELECT ${list} FROM backup.${table}`,
        )
      }
      database.exec('DELETE FROM main.sessions')
      // Record numbers go on from the highest the backup used, so phones fetch everything.
      const highest = database.prepare('SELECT MAX(seq) AS seq FROM main.records').get() as {
        seq: number | null
      }
      const theirSeq = hasTable(database, 'backup', 'meta')
        ? (database.prepare("SELECT value FROM backup.meta WHERE key = 'seq'").get() as
            { value: string } | undefined)
        : undefined
      const seq = Math.max(highest.seq ?? 0, Number(theirSeq?.value ?? 0))
      writeMeta(database, 'seq', String(seq))
      writeMeta(database, 'setupCode', undefined)
      writeMeta(database, 'ownerReset', undefined)
      const generation = randomUUID()
      writeMeta(database, GENERATION_KEY, generation)

      return generation
    })
  } finally {
    detach(database)
  }
}
