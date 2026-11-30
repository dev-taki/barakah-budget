const KEY = 'pending-invite-path'

// sessionStorage can throw (private mode, blocked storage); the feature degrades to nothing.
export function rememberPendingInvite(path: string): void {
  try {
    if (path.startsWith('/invite/')) sessionStorage.setItem(KEY, path)
  } catch {
    // ignore
  }
}

export function pendingInvite(): string | null {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function clearPendingInvite(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
