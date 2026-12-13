import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser'
import type { Access, Permissions, Role } from '../core/access'
import type {
  PushDevice,
  PushResult,
  PushTexts,
  SecurityEvent,
  SecuritySummary,
} from '../core/security'
import type {
  AccountInfo,
  Member,
  PasskeyInfo,
  ServerAccount,
  ServerBackup,
  SignedInDevice,
  SyncRequest,
  SyncResponse,
} from '../core/syncFormat'

/* Calls to the Mazono server. All requests go to the same address the app came from. */

/** The server said this device is not signed in (any more). */
export class SignedOutError extends Error {
  public constructor() {
    super('signed-out')
  }
}

/** The server refused a request; `code` is its short reason (e.g. "wrong-credentials"). */
export class ApiError extends Error {
  public readonly code: string
  public readonly status: number

  public constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

export interface ServerStatus {
  // The server says which app it serves: "mazono", or the app's first name on servers (and
  // phones) from before the rename. Both are accepted.
  app: 'mazono'
  version: string
  needsSetup: boolean
  /** Opened from outside your own network: creating the administrator needs the setup code. */
  setupCodeNeeded?: boolean
}

/** Give up on a request after `ms` (AbortSignal.timeout only exists from iOS 16). */
function timeout(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms)
  }
  const controller = new AbortController()
  setTimeout(() => controller.abort(), ms)

  return controller.signal
}

async function call<T>(path: string, body?: unknown, timeoutMs = 20_000): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
    signal: timeout(timeoutMs),
  })
  if (response.status === 401 && path !== '/api/login' && path !== '/api/passkey-login') {
    throw new SignedOutError()
  }
  if (!response.ok) {
    const reason = (await response.json().catch(() => ({}))) as { error?: string }
    throw new ApiError(response.status, reason.error ?? `http-${response.status}`)
  }

  return (await response.json()) as T
}

/**
 * Is there a Mazono server behind this app? Undefined when the app runs on its own
 * (e.g. `npm run dev` without the server) or the server cannot be reached right now.
 */
export async function serverStatus(): Promise<ServerStatus | undefined> {
  if (!navigator.onLine) {
    return undefined
  }

  try {
    const status = await call<ServerStatus>('/api/status', undefined, 5000)
    return status?.app === 'mazono' ? status : undefined
  } catch {
    return undefined
  }
}

export async function createOwner(username: string, password: string, setupCode: string) {
  return await call<AccountInfo>('/api/setup', { username, password, setupCode })
}

export async function signIn(username: string, password: string) {
  return await call<AccountInfo>('/api/login', { username, password })
}

/* ---------- passkeys ---------- */

export async function listPasskeys() {
  return await call<PasskeyInfo[]>('/api/passkeys')
}

export async function passkeyOptions() {
  return await call<PublicKeyCredentialCreationOptionsJSON>('/api/passkeys/options', {})
}

export async function savePasskey(response: RegistrationResponseJSON) {
  return await call<PasskeyInfo[]>('/api/passkeys', { response })
}

export async function removePasskey(id: string) {
  return await call<PasskeyInfo[]>(`/api/passkeys/${encodeURIComponent(id)}/remove`, {})
}

export async function passkeyLoginOptions() {
  return await call<{ challengeId: string; options: PublicKeyCredentialRequestOptionsJSON }>(
    '/api/passkey-login/options',
    {},
  )
}

export async function passkeyLogin(challengeId: string, response: AuthenticationResponseJSON) {
  return await call<AccountInfo>('/api/passkey-login', { challengeId, response })
}

/* ---------- the server's backups (installation owner) ---------- */

export async function listBackups() {
  return await call<ServerBackup[]>('/api/backups')
}

/** Where the browser downloads a backup; `now` makes a copy this moment. */
export function backupDownloadUrl(name: string) {
  return `/api/backups/${encodeURIComponent(name)}/download`
}

export interface RestoreResult {
  ok: boolean
  accounts: number
  groves: number
}

export async function restoreServerBackup(name: string) {
  return await call<RestoreResult>(
    `/api/backups/${encodeURIComponent(name)}/restore`,
    {},
    120_000,
  )
}

/** Sends a backup file from this device and restores it. */
export async function restoreBackupFile(file: File) {
  const response = await fetch('/api/backups/restore-file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
    credentials: 'same-origin',
    signal: timeout(300_000),
  })
  if (response.status === 401) {
    throw new SignedOutError()
  }
  if (!response.ok) {
    const reason = (await response.json().catch(() => ({}))) as { error?: string }
    throw new ApiError(response.status, reason.error ?? `http-${response.status}`)
  }

  return (await response.json()) as RestoreResult
}

/* ---------- phone notifications (installation owner) ---------- */

export async function pushStatus(endpoint?: string) {
  const query = endpoint ? `?endpoint=${encodeURIComponent(endpoint)}` : ''

  return await call<{ publicKey: string; subscribed: boolean; devices: PushDevice[] }>(
    `/api/push${query}`,
  )
}

export async function pushSubscribe(subscription: PushSubscriptionJSON, texts: PushTexts) {
  return await call<{ ok: boolean }>('/api/push/subscribe', { subscription, texts })
}

export async function pushUnsubscribe(endpoint: string) {
  return await call<{ ok: boolean }>('/api/push/unsubscribe', { endpoint })
}

export async function pushTest() {
  return await call<PushResult[]>('/api/push/test', {})
}

/** Settings → Security (installation owner). */
export async function listSecurity() {
  return await call<SecurityEvent[]>('/api/security')
}

export async function markSecuritySeen() {
  return await call<SecuritySummary>('/api/security/seen', {})
}

/** The owner's new password, with the code printed by `reset-owner` on the server. */
export async function resetOwner(code: string, password: string) {
  return await call<AccountInfo>('/api/owner-reset', { code, password })
}

export async function signOut() {
  return await call<{ ok: boolean }>('/api/logout', {})
}

export async function whoAmI() {
  return await call<AccountInfo>('/api/me')
}

export async function changePassword(current: string, next: string) {
  return await call<AccountInfo>('/api/password', { current, next })
}

/** The name used to greet this person ("" to use the sign-in name). */
export async function saveMyName(name: string) {
  return await call<AccountInfo>('/api/me/name', { name })
}

export async function syncCall(request: SyncRequest) {
  return await call<SyncResponse>('/api/sync', request, 60_000)
}

/** Remove a grove that holds no data (refused with "not-empty" otherwise). */
export async function removeFarm(farmId: string) {
  return await call<{ ok: boolean }>(`/api/farms/${encodeURIComponent(farmId)}/remove`, {})
}

/* ---------- people in a grove (administrators) ---------- */

export interface NewMember {
  username: string
  password: string
  role: Role
  permissions: Permissions
  /** Installation owner only: they start a grove of their own instead of joining this one. */
  ownGrove?: boolean
}

export async function listMembers(farmId: string) {
  return await call<Member[]>(`/api/farms/${encodeURIComponent(farmId)}/members`)
}

/** `existingAccount`: they already had an account, so their own password stays. */
export async function addMember(farmId: string, member: NewMember) {
  return await call<{ members: Member[]; existingAccount: boolean }>(
    `/api/farms/${encodeURIComponent(farmId)}/members`,
    member,
  )
}

export async function updateMember(farmId: string, userId: string, access: Access) {
  return await call<Member[]>(
    `/api/farms/${encodeURIComponent(farmId)}/members/${encodeURIComponent(userId)}`,
    access,
  )
}

export async function resetMemberPassword(farmId: string, userId: string, password: string) {
  return await call<Member[]>(
    `/api/farms/${encodeURIComponent(farmId)}/members/${encodeURIComponent(userId)}/password`,
    { password },
  )
}

export async function removeMember(farmId: string, userId: string) {
  return await call<Member[]>(
    `/api/farms/${encodeURIComponent(farmId)}/members/${encodeURIComponent(userId)}/remove`,
    {},
  )
}

/* ---------- every account, for the installation owner ---------- */

export async function listDevices() {
  return await call<SignedInDevice[]>('/api/sessions')
}

export async function signOutDevice(id: string) {
  return await call<{ ok: boolean }>(`/api/sessions/${id}/sign-out`, {})
}

export async function listAccounts() {
  return await call<ServerAccount[]>('/api/accounts')
}

export async function resetAccountPassword(userId: string, password: string) {
  return await call<ServerAccount[]>(`/api/accounts/${encodeURIComponent(userId)}/password`, {
    password,
  })
}

export async function removeAccount(userId: string) {
  return await call<ServerAccount[]>(`/api/accounts/${encodeURIComponent(userId)}/remove`, {})
}
