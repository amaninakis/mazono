import { mkdirSync, readdirSync, readFileSync, rmSync, statfsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildServer } from './app.ts'
import { backupName, backupsToRemove } from './backups.ts'
import { backupTo, openDatabase, readMeta, writeMeta } from './database.ts'
import { loggedSince, logSecurity } from './security.ts'
import { newSetupCode, setupBanner } from './setup.ts'
import { type AvailableUpdate, watchForUpdates } from './updates.ts'

/*
 * Starts the Mazono server. Settings (all optional):
 *   PORT         port to listen on (8080)
 *   DATA_DIR     where the database and its daily backups live (/data, or ./data outside Docker)
 *   STATIC_DIR   the built web app (../dist)
 *   MAZONO_PORT  the port people open it on, when Docker publishes it on another one (PORT)
 *   MAZONO_URL   the address people open it at, e.g. https://elies.example.org, shown in the log
 */

const here = dirname(fileURLToPath(import.meta.url))
const port = Number(process.env.PORT ?? 8080)
const dataDir = resolve(process.env.DATA_DIR ?? join(here, '..', 'data'))
const staticDir = resolve(process.env.STATIC_DIR ?? join(here, '..', 'dist'))
const backupDir = join(dataDir, 'backups')

mkdirSync(backupDir, { recursive: true })
const databaseFile = join(dataDir, 'mazono.db')
const database = openDatabase(databaseFile)
const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8')) as {
  version: string
}

const DAY = 86_400_000
/** Less free space than this, or than 5% of the disk, is worth telling the owner about. */
const LOW_DISK_BYTES = 1024 ** 3

/** One copy of the database a day, keeping the last two weeks (server/backups.ts). */
function dailyBackup() {
  try {
    const name = backupName(new Date())
    const files = readdirSync(backupDir)
    if (!files.includes(name)) {
      backupTo(database, join(backupDir, name))
      files.push(name)
    }

    for (const old of backupsToRemove(files)) {
      rmSync(join(backupDir, old))
    }
  } catch (error) {
    // Told to the owner (Settings → Security) once a day while it keeps failing.
    process.stderr.write(`Backup failed: ${String(error)}\n`)
    if (!loggedSince(database, 'backup-failed', Date.now() - DAY)) {
      logSecurity(
        database,
        { kind: 'backup-failed', detail: { error: String(error) } },
        Date.now(),
      )
    }
  }
  checkDisk()
}

function checkDisk() {
  try {
    const disk = statfsSync(dataDir)
    const free = disk.bavail * disk.bsize
    const low = free < LOW_DISK_BYTES || disk.bavail < disk.blocks * 0.05
    if (low && !loggedSince(database, 'disk-low', Date.now() - DAY)) {
      logSecurity(
        database,
        { kind: 'disk-low', detail: { freeMb: String(Math.round(free / 1024 ** 2)) } },
        Date.now(),
      )
    }
  } catch {
    // Some systems cannot say how much space is left: nothing to report then.
  }
}

/**
 * While there are no accounts, the setup code (kept in the database, so it stays the same
 * across restarts) and where to open the app are printed in the log.
 */
const needsSetup =
  (database.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number })
    .count === 0
let setupCode = readMeta(database, 'setupCode')
if (needsSetup && !setupCode) {
  setupCode = newSetupCode()
  writeMeta(database, 'setupCode', setupCode)
}
const addressesSeen = new Set<string>()

function setupOpened(address: string, codeNeeded: boolean) {
  if (!addressesSeen.has(address)) {
    addressesSeen.add(address)
    const note = codeNeeded
      ? 'the setup code is needed'
      : 'your own network: no setup code needed'
    process.stdout.write(`The setup page was opened at ${address} (${note})\n`)
  }
}

function setUp() {
  writeMeta(database, 'setupCode', undefined)
  setupCode = undefined
  process.stdout.write('Mazono is set up: the setup code is no longer needed.\n')
}

/** A newer release, found by the daily check (server/updates.ts). */
let availableUpdate: AvailableUpdate | undefined

async function start() {
  const app = await buildServer({
    database,
    staticDir,
    version: pkg.version,
    backupDir,
    setupCode: needsSetup ? setupCode : undefined,
    onSetupOpened: setupOpened,
    onSetUp: setUp,
    availableUpdate: () => availableUpdate,
  })
  if (process.env.MAZONO_UPDATE_CHECK !== 'off') {
    watchForUpdates({
      current: pkg.version,
      onFound(update) {
        if (update && update.version !== availableUpdate?.version) {
          process.stdout.write(`Mazono ${update.version} is available: ${update.url}\n`)
        }
        availableUpdate = update
      },
    })
  }
  dailyBackup()
  setInterval(dailyBackup, 60 * 60_000).unref()

  function stop() {
    void app.close().then(() => {
      database.close()
      process.exit(0)
    })
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)

  await app.listen({ port, host: '0.0.0.0' })
  process.stdout.write(`Mazono ${pkg.version} on port ${port}, data in ${databaseFile}\n`)
  if (needsSetup && setupCode) {
    process.stdout.write(
      setupBanner({
        code: setupCode,
        port: Number(process.env.MAZONO_PORT || port),
        url: process.env.MAZONO_URL,
      }),
    )
  }
}

void start()
