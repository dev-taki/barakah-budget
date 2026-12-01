import { queryClient } from '@/lib/queryClient'
import { supabase } from '@/lib/supabase'

/** Only same-origin paths may be a post-sign-in destination (no open redirect). */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/'
}

export async function signInWithEmail(email: string, next: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}${safeNext(next)}` },
  })
  if (error) throw error
}

export async function signInWithGoogle(next: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}${safeNext(next)}` },
  })
  if (error) throw error
}

export async function signInWithPhone(phone: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ phone })
  if (error) throw error
}

export async function verifyPhoneOtp(phone: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' })
  if (error) throw error
}

/**
 * Signs out and drops every cached query, so the next account on this device never sees the
 * previous one's households or figures. A failure is thrown for the caller to show.
 */
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
  queryClient.clear()
}
