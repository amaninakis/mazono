import type { DatabaseSync } from 'node:sqlite'
import { hashToken } from './auth.ts'
import { readMeta, writeMeta } from './database.ts'
import { newSetupCode, plainSetupCode } from './setup.ts'

/*
 * A new password for the installation owner, who cannot be reset by anyone else. Only someone
 * who can run commands on the server (`reset-owner`, see server/reset-owner.ts) gets the code,
 * the same proof as the setup code: whoever controls the server already controls the data.
 */

const META_KEY = 'ownerReset'
/** How long a printed code works. */
export const RESET_MINUTES = 15
/** Wrong codes before the code stops working and a new one must be printed. */
const MAX_TRIES = 5

interface StoredReset {
  hash: string
  expires: number
  tries: number
}

/** A new code for the owner (replacing any earlier one), kept only as a hash. */
export function createOwnerReset(database: DatabaseSync, now: number): string {
  const code = newSetupCode()
  const stored: StoredReset = {
    hash: hashToken(plainSetupCode(code)),
    expires: now + RESET_MINUTES * 60_000,
    tries: 0,
  }
  writeMeta(database, META_KEY, JSON.stringify(stored))

  return code
}

export type ResetCheck = 'ok' | 'wrong' | 'none'

/**
 * Is this the printed code? A right code is used up; wrong ones are counted, and after
 * MAX_TRIES (or once it has expired) there is no code any more.
 */
export function redeemOwnerReset(
  database: DatabaseSync,
  typed: unknown,
  now: number,
): ResetCheck {
  const text = readMeta(database, META_KEY)
  if (!text) {
    return 'none'
  }
  const stored = JSON.parse(text) as StoredReset
  if (stored.expires < now || stored.tries >= MAX_TRIES) {
    writeMeta(database, META_KEY, undefined)
    return 'none'
  }
  if (typeof typed === 'string' && hashToken(plainSetupCode(typed)) === stored.hash) {
    writeMeta(database, META_KEY, undefined)
    return 'ok'
  }
  stored.tries += 1
  writeMeta(database, META_KEY, stored.tries >= MAX_TRIES ? undefined : JSON.stringify(stored))

  return 'wrong'
}

/**
 * What `reset-owner` prints: the owner's username (in case that was forgotten too) and the
 * code.
 */
export function resetBanner(input: { username: string; code: string }): string {
  const lines = [
    'A new password for the Mazono owner.',
    `Username:    ${input.username}`,
    `Reset code:  ${input.code}`,
    `In the app tap “Forgot your password?” and enter this code within ${RESET_MINUTES} minutes.`,
  ]
  const rule = '─'.repeat(Math.max(...lines.map((line) => line.length)) + 2)

  return [rule, ...lines.map((line) => ` ${line}`), rule, ''].join('\n')
}
