import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import * as businessService from '../services/business.service'
import type { Business } from '../types'

type AuthStatus = 'loading' | 'ready'

interface AuthContextValue {
  status: AuthStatus
  session: Session | null
  user: User | null
  /** The business owned by the signed-in user (null when none exists yet). */
  business: Business | null
  /** True until the first business fetch for this session has completed. */
  businessLoaded: boolean
  refreshBusiness: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** Safety net: never let a hung network keep the loading screen forever. */
const SESSION_RESOLVE_TIMEOUT_MS = 6000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [business, setBusiness] = useState<Business | null>(null)
  const [businessLoaded, setBusinessLoaded] = useState(false)

  const loadBusiness = useCallback(async () => {
    const { data, error } = await businessService.getMyBusiness()
    // An error here is non-fatal for the shell; surfaces degrade gracefully.
    if (error) console.warn('[auth] business load failed:', error)
    setBusiness(data ?? null)
    setBusinessLoaded(true)
  }, [])

  const refreshBusiness = useCallback(async () => {
    await loadBusiness()
  }, [loadBusiness])

  useEffect(() => {
    let mounted = true
    const guard = window.setTimeout(() => {
      if (mounted) setStatus('ready')
    }, SESSION_RESOLVE_TIMEOUT_MS)

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return
        setSession(data.session)
        setStatus('ready')
        if (data.session) void loadBusiness()
      })
      .finally(() => window.clearTimeout(guard))

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (!mounted) return
      setSession(next)
      if (event === 'SIGNED_IN' && next) {
        setBusinessLoaded(false)
        void loadBusiness()
      }
      if (event === 'SIGNED_OUT') {
        setBusiness(null)
        setBusinessLoaded(false)
      }
      // TOKEN_REFRESHED simply swaps tokens; session state already updated.
    })

    return () => {
      mounted = false
      window.clearTimeout(guard)
      subscription.unsubscribe()
    }
  }, [loadBusiness])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    // SIGNED_OUT listener clears derived state.
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      business,
      businessLoaded,
      refreshBusiness,
      signOut,
    }),
    [status, session, business, businessLoaded, refreshBusiness, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}
