/**
 * Can this browser use passkeys here? They need a secure address (HTTPS, or localhost) and a
 * browser that knows them; otherwise the buttons are not shown.
 */
export function passkeysPossible(): boolean {
  return window.isSecureContext && typeof window.PublicKeyCredential === 'function'
}

/** The person closed the phone's passkey screen, or it timed out: not an error to show. */
export function wasCancelled(error: unknown): boolean {
  return (
    error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'AbortError')
  )
}
