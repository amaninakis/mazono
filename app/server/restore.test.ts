import type { AccountInfo, ServerBackup } from '../src/core/syncFormat.ts'
import { Buffer } from 'node:buffer'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { buildServer, SESSION_COOKIE } from './app.ts'
import { backupTo, openDatabase } from './database.ts'
import { checkBackup, dataGeneration, restoreBackup } from './restore.ts'

function cookieOf(response: { cookies: { name: string; value: string }[] }) {
  const cookies: Record<string, string> = {}
  const cookie = response.cookies.find((x) => x.name === SESSION_COOKIE)
  if (cookie) {
    cookies[SESSION_COOKIE] = cookie.value
  }

  return cookies
}

function field(name: string) {
  return {
    table: 'fields',
    id: name,
    updatedAt: 1_800_000_000_000,
    data: {
      id: name,
      farmId: 'grove',
      name,
      trees: 10,
      archived: false,
      order: 0,
      updatedAt: 1,
    },
  }
}

async function serverWithGrove() {
  const folder = mkdtempSync(join(tmpdir(), 'mazono-'))
  const backupDir = join(folder, 'backups')
  const database = openDatabase(join(folder, 'mazono.db'))
  const { mkdirSync } = await import('node:fs')
  mkdirSync(backupDir)
  const app = await buildServer({ database, backupDir, now: () => 1_800_000_000_000 })
  const setup = await app.inject({
    method: 'POST',
    url: '/api/setup',
    payload: { username: 'andreas', password: 'olive-grove-1' },
  })
  const owner = cookieOf(setup)

  async function sync(changes: object[]) {
    return await app.inject({
      method: 'POST',
      url: '/api/sync',
      cookies: owner,
      payload: { farmId: 'grove', since: 0, clientNow: 1_800_000_000_000, changes },
    })
  }

  function fieldNames() {
    const rows = database
      .prepare("SELECT id FROM records WHERE tbl = 'fields' ORDER BY id")
      .all() as { id: string }[]

    return rows.map((row) => row.id)
  }

  return { app, database, backupDir, owner, sync, fieldNames }
}

describe('restoring a backup', () => {
  it('puts every record back, signs everyone out and changes the generation', async () => {
    const server = await serverWithGrove()
    await server.sync([field('north')])
    const before = dataGeneration(server.database)
    backupTo(server.database, join(server.backupDir, 'mazono-2026-11-24.db'))
    await server.sync([field('south')])

    expect(server.fieldNames()).toEqual(['north', 'south'])

    const restored = await server.app.inject({
      method: 'POST',
      url: '/api/backups/mazono-2026-11-24.db/restore',
      cookies: server.owner,
    })

    expect(restored.json()).toMatchObject({ ok: true, accounts: 1, groves: 1 })
    expect(server.fieldNames()).toEqual(['north'])
    expect(
      (await server.app.inject({ url: '/api/me', cookies: server.owner })).statusCode,
    ).toBe(401)
    const login = await server.app.inject({
      method: 'POST',
      url: '/api/login',
      payload: { username: 'andreas', password: 'olive-grove-1' },
    })
    const generation = login.json<AccountInfo>().generation

    expect(generation).toBeTruthy()
    expect(generation).not.toBe(before)
    expect(
      readdirSync(server.backupDir).some((name) => name.startsWith('mazono-before-restore-')),
    ).toBe(true)
  })

  it('lists and downloads backups for the owner only', async () => {
    const server = await serverWithGrove()
    backupTo(server.database, join(server.backupDir, 'mazono-2026-11-24.db'))
    const list = await server.app.inject({ url: '/api/backups', cookies: server.owner })

    expect(list.json<ServerBackup[]>().map((backup) => backup.name)).toEqual([
      'mazono-2026-11-24.db',
    ])

    const now = await server.app.inject({
      url: '/api/backups/now/download',
      cookies: server.owner,
    })

    expect(now.statusCode).toBe(200)
    expect(now.headers['content-disposition']).toMatch(/attachment; filename="mazono-.*\.db"/)
    expect(now.rawPayload.subarray(0, 15).toString()).toBe('SQLite format 3')

    expect((await server.app.inject({ url: '/api/backups' })).statusCode).toBe(401)
    const outside = await server.app.inject({
      url: '/api/backups/..%2Fmazono.db/download',
      cookies: server.owner,
    })

    expect(outside.statusCode).toBe(404)
  })

  it('refuses a file that is not a backup', async () => {
    const server = await serverWithGrove()
    const response = await server.app.inject({
      method: 'POST',
      url: '/api/backups/restore-file',
      cookies: server.owner,
      headers: { 'content-type': 'application/octet-stream' },
      payload: Buffer.from('hello, not a database'),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toMatchObject({ error: 'not-a-backup' })
  })

  it('restores a backup from an older version with fewer columns and tables', () => {
    const folder = mkdtempSync(join(tmpdir(), 'mazono-'))
    const old = new DatabaseSync(join(folder, 'old.db'))
    old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT, password_hash TEXT,
      is_owner INTEGER, must_change_password INTEGER, disabled INTEGER, created_at INTEGER)`)
    old.exec('CREATE TABLE farms (id TEXT PRIMARY KEY, created_by TEXT, created_at INTEGER)')
    old.exec(`CREATE TABLE records (farm_id TEXT, tbl TEXT, id TEXT, data TEXT,
      updated_at INTEGER, seq INTEGER, PRIMARY KEY (farm_id, tbl, id))`)
    old.exec("INSERT INTO users VALUES ('u1', 'andreas', 'x', 1, 0, 0, 1)")
    old.exec("INSERT INTO farms VALUES ('grove', 'u1', 1)")
    old.exec("INSERT INTO records VALUES ('grove', 'fields', 'north', '{}', 1, 7)")
    old.close()

    const database = openDatabase(':memory:')

    expect(checkBackup(database, join(folder, 'old.db'))).toMatchObject({
      ok: true,
      groves: 1,
    })
    restoreBackup(database, join(folder, 'old.db'))

    const user = database.prepare('SELECT username, may_create_grove FROM users').get()

    expect(user).toEqual({ username: 'andreas', may_create_grove: 0 })
    const seq = database.prepare("SELECT value FROM meta WHERE key = 'seq'").get()

    expect(seq).toEqual({ value: '7' })
  })
})
