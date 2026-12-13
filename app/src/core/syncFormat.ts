import type { Permissions, Role } from './access'
import type { SecuritySummary } from './security'

/*
 * What the app and the server exchange when syncing. Shared by both sides, so it holds no
 * browser or Node code.
 */

/** Tables that sync. `farms` and `settings` have one row per farm; the rest many. */
export const SYNC_TABLES = [
  'farms',
  'settings',
  'fields',
  'units',
  'taskTypes',
  'entries',
  'mills',
  'chargeTypes',
  'locations',
  'extractions',
  'stockMovements',
  'categories',
  'transactions',
] as const

export type SyncTable = (typeof SYNC_TABLES)[number]

/** One record as sent over the wire. `data` is the full row as stored on the device. */
export interface SyncRecord {
  table: SyncTable
  id: string
  data: Record<string, unknown>
  /** ms epoch of the last change (server clock once accepted). */
  updatedAt: number
}

export interface SyncRequest {
  farmId: string
  /** Last server sequence number this device has; 0 for everything. */
  since: number
  /** The device's clock when sending, so the server can correct a wrong phone clock. */
  clientNow: number
  changes: SyncRecord[]
}

export interface SyncResponse {
  /** Server sequence number to send as `since` next time. */
  seq: number
  /** Records changed on the server since `since`, plus any change of ours the server refused
   * because it already had a newer version. */
  records: SyncRecord[]
  /** True when there are more records to fetch (ask again with the new `seq`). */
  more: boolean
}

export interface AccountInfo {
  user: {
    id: string
    username: string
    /** The name the person goes by ("Ανδρέας"); empty when not given. */
    displayName?: string
    isOwner: boolean
    mustChangePassword: boolean
    /** May start a grove of their own (set by the installation owner). */
    mayCreateGrove: boolean
  }
  farms: { id: string; role: Role; permissions: Permissions }[]
  /**
   * Changes when the server is restored from a backup: a phone that saw another one drops its
   * data and loads the restored data (server/restore.ts).
   */
  generation?: string
  /** Installation owner only: security events not looked at yet (Settings → Security). */
  security?: SecuritySummary
  /** Installation owner only: a newer Mazono release (checked daily by the server). */
  update?: { version: string; url: string }
}

/** One of the server's backups (Settings → Data, installation owner). */
export interface ServerBackup {
  name: string
  size: number
  /** When it was written (ms). */
  at: number
}

/** A passkey of the signed-in account (Settings → Account). */
export interface PasskeyInfo {
  id: string
  /** "Chrome · Android": where it was added. */
  device: string
  createdAt: number
  lastUsed?: number
}

/** A person in a grove, as the grove's administrators see them. */
export interface Member {
  userId: string
  username: string
  role: Role
  permissions: Permissions
  isOwner: boolean
  mustChangePassword: boolean
}

/**
 * An account as the installation owner sees it, to help people. Grove names only for groves
 * the owner is in: the owner does not see other people's data.
 */
/** A device signed in to someone's account (Settings → Account → Signed-in devices). */
export interface SignedInDevice {
  /** Short id of the sign-in, used to sign it out. */
  id: string
  /** The browser's own description (user agent); see deviceName(). */
  device: string
  signedInAt: number
  lastUsed: number
  /** The device asking. */
  current: boolean
}

export interface ServerAccount {
  userId: string
  username: string
  isOwner: boolean
  mustChangePassword: boolean
  /** Created to start their own grove, and has not set it up yet. */
  waitingForGrove: boolean
  createdAt: number
  /** Last time one of their devices used the server; null if never signed in. */
  lastActive: number | null
  /** `admins`: how many administrators the grove has. */
  groves: { farmId: string; role: Role; people: number; admins: number; name?: string }[]
}

/** The id a row is stored under: `farmId` for settings, `id` for everything else. */
export function rowId(table: SyncTable, row: Record<string, unknown>): string {
  return String(table === 'settings' ? row.farmId : row.id)
}

/** Usernames: letters (any language), digits, dot, dash, underscore; 2–40 characters. */
export function isValidUsername(username: string): boolean {
  return /^[\p{L}\p{N}._-]{2,40}$/u.test(username)
}

export const MIN_PASSWORD_LENGTH = 8
