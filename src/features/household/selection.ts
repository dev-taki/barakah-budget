import { useSyncExternalStore } from 'react'

/**
 * Per-user, per-device choices about households, kept in localStorage: which household the
 * ledger shows (a partner may also view other households) and whether onboarding was settled.
 * localStorage can throw (private mode, blocked storage); every access degrades to "nothing saved".
 */
const selectedKey = (userId: string) => `barakah:selected-household:${userId}`
const onboardedKey = (userId: string) => `barakah:onboarded:${userId}`

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

// Keeps a choice for this page view when localStorage refuses it.
const memory = new Map<string, string>()

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    memory.set(key, value)
  }
  notify()
}
const get = (key: string) => read(key) ?? memory.get(key) ?? null

export function selectHousehold(userId: string, householdId: string): void {
  write(selectedKey(userId), householdId)
}

export function useSelectedHouseholdId(userId: string | undefined): string | null {
  return useSyncExternalStore(subscribe, () => (userId ? get(selectedKey(userId)) : null))
}

/** The user chose (or no longer needs) onboarding: with no household, `/` opens the personal ledger. */
export function markOnboarded(userId: string): void {
  write(onboardedKey(userId), '1')
}

export function useOnboarded(userId: string | undefined): boolean {
  return useSyncExternalStore(subscribe, () => (userId ? get(onboardedKey(userId)) === '1' : false))
}
