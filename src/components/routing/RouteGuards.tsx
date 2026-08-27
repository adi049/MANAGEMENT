import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { FullScreenLoader } from '../feedback/FullScreenLoader'

/**
 * Route guards — authorization gates live here and nowhere else.
 *
 *  RequireAuth       → session must exist, otherwise /login (remembers target)
 *  RequireBusiness   → session + a business must exist, otherwise /setup
 *  RedirectIfBusiness→ /setup only when no business yet
 *  GuestOnly         → /login & friends only when signed out
 */

export function RequireAuth() {
  const { status, session } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullScreenLoader label="Verifying your session" />
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}

export function RequireBusiness() {
  const { status, session, business, businessLoaded } = useAuth()

  if (status === 'loading' || (session && !businessLoaded)) {
    return <FullScreenLoader label="Loading your business" />
  }
  if (session && businessLoaded && !business) {
    return <Navigate to="/setup" replace />
  }
  return <Outlet />
}

export function RedirectIfBusiness() {
  const { status, session, business, businessLoaded } = useAuth()

  if (status === 'loading' || (session && !businessLoaded)) {
    return <FullScreenLoader label="Loading your business" />
  }
  if (business) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

export function GuestOnly() {
  const { status, session } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullScreenLoader label="Verifying your session" />
  if (session) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/dashboard'} replace />
  }
  return <Outlet />
}
