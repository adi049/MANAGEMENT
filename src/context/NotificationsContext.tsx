import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from './AuthContext'
import * as notificationsService from '../services/notifications.service'

/**
 * Shared unread-notification state.
 *
 * The header badge, the Notifications page and the dashboard alerts panel all
 * read/write through this context so read-state mutations update the badge
 * immediately — without any full-page reload and WITHOUT polling/timers.
 * The count only refetches on:
 *  - session/business change (login, logout, business switch)
 *  - explicit refreshUnread() calls after a mutation or a user gesture
 *    (opening the bell dropdown, completing a renewal…)
 */

interface NotificationsContextValue {
  /** null until the first fetch for the current session completes. */
  unreadCount: number | null
  /** Re-read the server-side count (existing RPC — cheap, source of truth). */
  refreshUnread: () => Promise<void>
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user, business, businessLoaded } = useAuth()
  const [unreadCount, setUnreadCount] = useState<number | null>(null)

  const refreshUnread = useCallback(async () => {
    const result = await notificationsService.getUnreadCount()
    if (result.data !== null) setUnreadCount(result.data)
    // Errors are deliberately silent here — the badge degrades (stays as-is)
    // and full surfaces (page/dropdown) show their own error states.
  }, [])

  useEffect(() => {
    if (user && businessLoaded && business) {
      void refreshUnread()
    } else if (!user) {
      setUnreadCount(null)
    }
  }, [user, business, businessLoaded, refreshUnread])

  const value = useMemo(() => ({ unreadCount, refreshUnread }), [unreadCount, refreshUnread])
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext)
  if (!ctx) throw new Error('useNotifications must be used within <NotificationsProvider>')
  return ctx
}
