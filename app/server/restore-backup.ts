import { existsSync, readdirSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { backupTo, openDatabase } from './database.ts'
import { checkBackup, restoreBackup } from './restore.ts'
import { logSecurity } from './security.ts'

/*
 * `restore-backup`: puts the whole server back to one of its backups, for when the app cannot
 * be opened. Run it where Mazono runs:
 *   docker compose exec mazono restore-backup                         lists the backups
 *   docker compose exec mazono restore-backup mazono-2026-11-24.db --yes
 * A copy of how things are now is kept first. Everyone is signed out; phones load the restored
 * data the next time they sync.
 */

const here = dirname(fileURLToPath(import.meta.url))
const dataDir = resolve(process.env.DATA_DIR ?? join(here, '..', 'data'))
const backupDir = join(dataDir, 'backups')
const [name, confirm] = process.argv.slice(2)

if (!name) {
  const files = existsSync(backupDir)
    ? readdirSync(backupDir)
        .filter((file) => file.endsWith('.db'))
        .sort()
        .reverse()
    : []
  process.stdout.write(
    files.length
      ? `Backups in ${backupDir}:\n${files.map((file) => `  ${file}`).join('\n')}\n` +
          'Restore one with: restore-backup <name> --yes\n'
      : 'There are no backups yet.\n',
  )
} else {
  const path = isAbsolute(name) ? name : join(backupDir, name)
  const database = openDatabase(join(dataDir, 'mazono.db'))
  const check = existsSync(path) ? checkBackup(database, path) : { ok: false }
  if (!check.ok) {
    process.stdout.write(
      'reason' in check && check.reason === 'no-owner'
        ? `${path} was made before the server was set up: it has no accounts to restore.\n`
        : `${path} is not a Mazono backup that can be restored.\n`,
    )
    process.exitCode = 1
  } else if (confirm !== '--yes') {
    process.stdout.write(
      `${name}: ${check.accounts} accounts, ${check.groves} groves.\n` +
        'Everything on the server will be replaced by this backup, and everyone signed out.\n' +
        `To go ahead: restore-backup ${name} --yes\n`,
    )
  } else {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    const kept = join(backupDir, `mazono-before-restore-${stamp}.db`)
    backupTo(database, kept)
    restoreBackup(database, path)
    logSecurity(database, { kind: 'backup-restored', detail: { from: name } }, Date.now())
    process.stdout.write(`Restored ${name}. How things were is kept in ${kept}.\n`)
  }
  database.close()
}
