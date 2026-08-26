import { supabase } from '../lib/supabase'

/**
 * Authentication service — the ONLY place auth calls are made.
 * Every function maps Supabase errors to user-safe messages; raw backend
 * errors never reach the UI.
 */

export class UnreachableServerError extends Error {}

export function describeAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('network request')) {
    return 'Unable to reach the authentication server. Check your connection and Supabase configuration.'
  }
  if (m.includes('invalid login')) return 'Incorrect email or password.'
  if (m.includes('email not confirmed')) return 'Please confirm your email address before signing in.'
  if (m.includes('already registered') || m.includes('already been registered')) {
    return 'An account with this email already exists.'
  }
  if (m.includes('password')) return 'Password is too weak. Use at least 6 characters.'
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a moment and try again.'
  return 'Something went wrong. Please try again.'
}

export async function signIn(email: string, password: string): Promise<{ error: string | null }> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  return { error: error ? describeAuthError(error.message) : null }
}

export async function signUp(email: string, password: string): Promise<{
  error: string | null
  /** True when Supabase requires email confirmation before a session exists. */
  needsEmailConfirmation: boolean
}> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: `${window.location.origin}/login` },
  })
  if (error) return { error: describeAuthError(error.message), needsEmailConfirmation: false }
  return { error: null, needsEmailConfirmation: !data.session }
}

export async function sendPasswordReset(email: string): Promise<{ error: string | null }> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/login`,
  })
  return { error: error ? describeAuthError(error.message) : null }
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}
