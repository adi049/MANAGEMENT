import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  BellOff,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Settings as SettingsIcon,
} from 'lucide-react'
import { cn, initialsOf } from '../lib/utils'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationsContext'
import { useDismiss } from '../hooks/useDismiss'
import { EmptyState } from '../components/ui/Card'
import { Skeleton } from '../components/ui/Skeleton'
import { NotificationRow } from '../components/notifications/NotificationRow'
import { pageMeta } from './nav'
import { useSignOut } from './Sidebar'
import * as notificationsService from '../services/notifications.service'
import type { AppNotification } from '../services/notifications.service'
import { NOTIFICATIONS_BELL_PREVIEW } from '../lib/constants'

function NotificationsMenu() {
  const navigate = useNavigate()
  const { unreadCount, refreshUnread } = useNotifications()
  const [open, setOpen] = useState(false)
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false))

  const [recent, setRecent] = useState<AppNotification[] | null>(null)
  const [recentError, setRecentError] = useState<string | null>(null)
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set())

  // Refresh on each open (user gesture — no polling/timers anywhere).
  useEffect(() => {
    if (!open) return
    let alive = true
    setRecent(null)
    setRecentError(null)
    void refreshUnread()
    void notificationsService.listNotifications(false).then((result) => {
      if (!alive) return
      if (result.error || !result.data) {
        setRecentError(result.error ?? 'Unable to load your notifications right now.')
      } else {
        setRecent(result.data.slice(0, NOTIFICATIONS_BELL_PREVIEW))
      }
    })
    return () => {
      alive = false
    }
  }, [open, refreshUnread])

  async function markRead(n: AppNotification) {
    if (n.is_read || busyIds.has(n.notification_id)) return
    setBusyIds((prev) => new Set(prev).add(n.notification_id))
    setRecent((prev) =>
      prev ? prev.map((r) => (r.notification_id === n.notification_id ? { ...r, is_read: true } : r)) : prev,
    )
    const result = await notificationsService.markNotificationRead(n.notification_id)
    setBusyIds((prev) => {
      const next = new Set(prev)
      next.delete(n.notification_id)
      return next
    })
    if (result.error) {
      setRecent((prev) =>
        prev
          ? prev.map((r) => (r.notification_id === n.notification_id ? { ...r, is_read: false } : r))
          : prev,
      )
    }
    void refreshUnread()
  }

  function openNotification(n: AppNotification) {
    if (!n.is_read) void markRead(n)
    setOpen(false)
    navigate(n.member_id ? `/members/${n.member_id}` : '/notifications')
  }

  const badge = unreadCount !== null && unreadCount > 0

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={badge ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
        className={cn(
          'relative rounded-lg p-2 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
          open ? 'bg-white/[0.06] text-zinc-100' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100',
        )}
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden />
        {badge && (
          <span className="absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold leading-none text-ink-950">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-96 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/[0.07] bg-ink-900 shadow-pop">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <p className="text-sm font-semibold text-zinc-100">Notifications</p>
            {badge && (
              <span className="rounded-full border border-brand-500/25 bg-brand-500/[0.1] px-2 py-0.5 text-[11px] font-medium text-brand-300">
                {unreadCount} unread
              </span>
            )}
          </div>

          {recentError ? (
            <div className="flex items-center justify-between gap-3 px-4 py-5">
              <p className="text-[13px] text-rose-300">{recentError}</p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  requestAnimationFrame(() => setOpen(true))
                }}
                className="shrink-0 rounded text-[12.5px] font-medium text-brand-300 hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                Retry
              </button>
            </div>
          ) : recent === null ? (
            <ul className="divide-y divide-white/[0.05]">
              {Array.from({ length: 3 }).map((_, i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-3">
                  <Skeleton className="h-8 w-8 rounded-lg" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-2.5 w-4/5" />
                  </div>
                </li>
              ))}
            </ul>
          ) : recent.length === 0 ? (
            <EmptyState
              compact
              icon={BellOff}
              title="You're all caught up."
              description="Payment-due and expiry alerts from your workspace will land here."
            />
          ) : (
            <ul className="max-h-[min(24rem,60vh)] divide-y divide-white/[0.05] overflow-y-auto">
              {recent.map((n) => (
                <NotificationRow
                  key={n.notification_id}
                  notification={n}
                  dense
                  busy={busyIds.has(n.notification_id)}
                  onOpen={openNotification}
                  onMarkRead={(row) => void markRead(row)}
                />
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() => {
              setOpen(false)
              navigate('/notifications')
            }}
            className="flex w-full items-center justify-center gap-1.5 border-t border-white/[0.06] px-4 py-2.5 text-[12.5px] font-medium text-brand-300 transition-colors hover:bg-white/[0.03] hover:text-brand-200 focus:outline-none focus-visible:bg-white/[0.05]"
          >
            View all notifications
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { user } = useAuth()
  const signOut = useSignOut()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false))
  const email = user?.email ?? ''

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-lg p-1 pr-1.5 transition-colors duration-150 hover:bg-white/[0.05] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
      >
        <span
          aria-hidden
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-ink-700 text-[11px] font-semibold text-zinc-300"
        >
          {initialsOf(email)}
        </span>
        <ChevronDown
          className={cn('h-3.5 w-3.5 text-zinc-500 transition-transform duration-150', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-white/[0.07] bg-ink-900 py-1.5 shadow-pop"
        >
          <div className="border-b border-white/[0.06] px-4 pb-3 pt-2">
            <p className="truncate text-sm font-medium text-zinc-100">{email}</p>
            <p className="mt-0.5 text-[11px] text-zinc-600">Business owner</p>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              navigate('/settings')
            }}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] text-zinc-300 transition-colors hover:bg-white/[0.04] focus:outline-none focus-visible:bg-white/[0.06]"
          >
            <SettingsIcon className="h-4 w-4 text-zinc-500" aria-hidden />
            Settings
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => void signOut()}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] text-rose-300/90 transition-colors hover:bg-rose-500/[0.06] focus:outline-none focus-visible:bg-white/[0.06]"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

export function Header({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const location = useLocation()
  const navigate = useNavigate()
  const meta = pageMeta(location.pathname)
  const [query, setQuery] = useState('')

  const submitSearch = (event: FormEvent) => {
    event.preventDefault()
    const q = query.trim()
    if (q) navigate(`/members?q=${encodeURIComponent(q)}`)
  }

  return (
    <header className="luna-header sticky top-0 z-30 border-b border-white/[0.06] bg-ink-950/80 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-semibold tracking-tight text-zinc-50">
            {meta.title}
          </h1>
          {meta.subtitle && (
            <p className="hidden truncate text-[11px] text-zinc-600 sm:block">{meta.subtitle}</p>
          )}
        </div>

        {/* Global member search — remotely queries the member index (wired in Phase 2) */}
        <form onSubmit={submitSearch} role="search" className="hidden w-72 md:block lg:w-80">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search members — name, phone, ID…"
              aria-label="Search members"
              className="h-9 w-full rounded-lg border border-white/[0.07] bg-ink-800/70 pl-9 pr-3 text-[13px] text-zinc-200 placeholder:text-zinc-600 transition-colors duration-150 focus:border-brand-500/40 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </form>

        <NotificationsMenu />
        <div className="h-6 w-px bg-white/[0.07]" aria-hidden />
        <UserMenu />
      </div>
    </header>
  )
}
