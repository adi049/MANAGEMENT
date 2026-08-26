/**
 * Runtime environment configuration.
 *
 * Only PUBLIC Supabase credentials belong here (anon/publishable key).
 * The service-role key must never appear in frontend code.
 */

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

function isLikelyUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export const env = {
  supabaseUrl: rawUrl,
  supabaseAnonKey: rawAnonKey,
  /** Are both variables present and at least well-formed? */
  configured: rawUrl.length > 0 && rawAnonKey.length > 0 && isLikelyUrl(rawUrl),
  /**
   * True when the committed preview placeholders are in use —
   * the UI then runs visually but shows a configuration banner
   * instead of pretending authentication works.
   */
  isPlaceholder:
    rawUrl.includes('placeholder.supabase.co') || rawAnonKey === 'placeholder-anon-key',
} as const
