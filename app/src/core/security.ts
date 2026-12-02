/*
 * Security events the installation owner sees in Settings → Security (server/security.ts
 * writes them). Shared by the server and the app.
 */

export type SecurityKind =
  | 'new-device'
  | 'password-changed'
  | 'password-reset'
  | 'owner-reset'
  | 'blocked'
  | 'backup-failed'
  | 'disk-low'
  | 'backup-restored'
  | 'passkey-added'
  | 'passkey-removed'

/** Worth a note on the home page, not only the dot on Settings. */
export const IMPORTANT_SECURITY: ReadonlySet<SecurityKind> = new Set<SecurityKind>([
  'blocked',
  'owner-reset',
  'backup-failed',
  'disk-low',
  'backup-restored',
])

export interface SecurityEvent {
  id: number
  at: number
  kind: SecurityKind
  /** Whose account it is about, if any. */
  username?: string
  /** E.g. device (user agent), by (who reset it), address, freeMb, error. */
  detail: Record<string, string>
  important: boolean
  /** Newer than the last time the owner opened the list. */
  unseen: boolean
}

export interface SecuritySummary {
  unseen: number
  important: number
}

/** A device the owner turned notifications on for, and how the last send to it went. */
export interface PushDevice {
  endpoint: string
  /** "Chrome · Windows" */
  device: string
  createdAt: number
}

export interface PushResult {
  device: string
  /** The push service took it; whether it shows is up to the device. */
  ok: boolean
  /** The push service's answer when it refused, e.g. 403 or 410. */
  status?: number
}

/**
 * A phone's notification texts, in its language, sent when it subscribes (the server has no
 * translations): {{name}}, {{by}}, {{device}}, {{freeMb}} and {{from}} are filled in.
 */
export interface PushTexts {
  title: string
  test: string
  fromFile: string
  kinds: Partial<Record<SecurityKind, string>>
}
