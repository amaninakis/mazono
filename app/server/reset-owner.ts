import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDatabase } from './database.ts'
import { createOwnerReset, resetBanner } from './ownerReset.ts'

/*
 * `reset-owner`: prints a one-time code that lets the installation owner choose a new
 * password in the app. Run it where Mazono runs, e.g.
 *   docker compose exec mazono reset-owner
 * It uses the same DATA_DIR as the server, and works while the server is running.
 */

const here = dirname(fileURLToPath(import.meta.url))
const dataDir = resolve(process.env.DATA_DIR ?? join(here, '..', 'data'))
const database = openDatabase(join(dataDir, 'mazono.db'))
const owner = database.prepare('SELECT username FROM users WHERE is_owner = 1').get() as
  { username: string } | undefined

if (owner) {
  process.stdout.write(
    resetBanner({ username: owner.username, code: createOwnerReset(database, Date.now()) }),
  )
} else {
  process.stdout.write('Mazono has no owner yet: open the app and use the setup code.\n')
  process.exitCode = 1
}
database.close()
