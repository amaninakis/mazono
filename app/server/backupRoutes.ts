import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { DatabaseSync } from 'node:sqlite'
import type { ServerBackup } from '../src/core/syncFormat.ts'
import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { backupTo } from './database.ts'
import { checkBackup, restoreBackup } from './restore.ts'

/*
 * Settings → Data, installation owner: the server's daily backups (download one to keep it
 * elsewhere, or a copy made right now) and putting everything back to one, from the server's
 * list or from a file. Before a restore the server keeps a copy of how things were.
 */

/** Backups this server writes: daily ones and the copy kept before each restore. */
const BACKUP_FILE = /^mazono-[\w-]+\.db$/
/** Large enough for many years of a grove's records. */
const UPLOAD_LIMIT = 512 * 1024 * 1024

export interface BackupContext {
  database: DatabaseSync
  backupDir: string
  now: () => number
  installationOwner: (request: FastifyRequest, reply: FastifyReply) => unknown
  /** After a restore: tell the owner (Security). */
  restored: (from: string) => void
}

function stamp(time: number) {
  return new Date(time).toISOString().slice(0, 19).replace(/[:T]/g, '-')
}

export function registerBackupRoutes(app: FastifyInstance, context: BackupContext): void {
  const { database, backupDir } = context

  app.addContentTypeParser(
    'application/octet-stream',
    { parseAs: 'buffer', bodyLimit: UPLOAD_LIMIT },
    (_request, body, done) => done(null, body),
  )

  function list(): ServerBackup[] {
    if (!existsSync(backupDir)) {
      return []
    }

    return readdirSync(backupDir)
      .filter((name) => BACKUP_FILE.test(name))
      .map((name) => {
        const info = statSync(join(backupDir, name))
        return { name, size: info.size, at: info.mtimeMs }
      })
      .sort((left, right) => right.at - left.at)
  }

  app.get('/api/backups', async (request, reply) =>
    context.installationOwner(request, reply) ? list() : await reply,
  )

  /** One of the server's backups, or `now` for a copy made this moment. */
  app.get<{ Params: { name: string } }>(
    '/api/backups/:name/download',
    async (request, reply) => {
      if (!context.installationOwner(request, reply)) {
        return await reply
      }
      const { name } = request.params
      let file: Buffer
      let fileName = name
      if (name === 'now') {
        fileName = `mazono-${stamp(context.now())}.db`
        const temporary = join(backupDir, `upload-${randomBytes(6).toString('hex')}.tmp`)
        backupTo(database, temporary)
        file = readFileSync(temporary)
        rmSync(temporary)
      } else if (BACKUP_FILE.test(name) && list().some((backup) => backup.name === name)) {
        file = readFileSync(join(backupDir, name))
      } else {
        return await reply.code(404).send({ error: 'not-found' })
      }

      return await reply
        .header('Content-Type', 'application/octet-stream')
        .header('Content-Disposition', `attachment; filename="${fileName}"`)
        .send(file)
    },
  )

  /** Keeps how things are now, then restores `path`. */
  function restoreFrom(path: string, label: string) {
    const check = checkBackup(database, path)
    if (!check.ok) {
      return { error: check.reason ?? 'not-a-backup' }
    }
    backupTo(database, join(backupDir, `mazono-before-restore-${stamp(context.now())}.db`))
    restoreBackup(database, path)
    context.restored(label)

    return { ok: true, accounts: check.accounts, groves: check.groves }
  }

  /** Restore one of the server's own backups. */
  app.post<{ Params: { name: string } }>(
    '/api/backups/:name/restore',
    async (request, reply) => {
      if (!context.installationOwner(request, reply)) {
        return await reply
      }
      const { name } = request.params
      if (!BACKUP_FILE.test(name) || !list().some((backup) => backup.name === name)) {
        return await reply.code(404).send({ error: 'not-found' })
      }
      const result = restoreFrom(join(backupDir, name), name)

      return 'error' in result ? await reply.code(400).send(result) : result
    },
  )

  /** Restore a backup file sent from the owner's device. */
  app.post('/api/backups/restore-file', async (request, reply) => {
    if (!context.installationOwner(request, reply)) {
      return await reply
    }
    const body = request.body
    if (!Buffer.isBuffer(body) || !body.length) {
      return await reply.code(400).send({ error: 'not-a-backup' })
    }
    const temporary = join(backupDir, `upload-${randomBytes(6).toString('hex')}.tmp`)
    writeFileSync(temporary, body)

    try {
      const result = restoreFrom(temporary, 'file')
      return 'error' in result ? await reply.code(400).send(result) : result
    } finally {
      rmSync(temporary, { force: true })
    }
  })
}
