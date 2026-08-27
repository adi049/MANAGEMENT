import { createClient } from '@supabase/supabase-js'
import { env } from './config'

/**
 * Singleton Supabase client (browser).
 *
 * Uses only the public anon key. Row Level Security on the database is the
 * authorization layer — every query is automatically scoped to the
 * authenticated business by existing RLS policies. Do not create additional
 * clients elsewhere; import this one.
 */
export const supabase = createClient(
  env.supabaseUrl || 'https://placeholder.supabase.co',
  env.supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true, // session lives in storage; refreshed automatically
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
)
