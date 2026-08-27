import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Bell, CheckCheck, Wallet } from 'lucide-react'
import { Card, EmptyState } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Skeleton'
import { NotificationRow } from '../../components/notifications/NotificationRow'
import { useToast } from '../../context/ToastContext'
import { useNotifications } from '../../context/NotificationsContext'
import * as notificationsService from '../../services/notifications.service'
import type { AppNotification } from '../../services/notifications.service'
import { NOTIFICATIONS_PAGE_SIZE } from '../../lib/constants'
import { cn } from '../../lib/utils'

/**
 * /notifications — the Notification Center.
 * Pure consumer of the existing backend stream (get_my_notifications,
 * get_unread_notification_count, mark_notification_read). The browser never
 * generates notifications; filters are client-side over the loaded,
 * business-scoped result (the existing getter has no filter params).
 */

/** Filter presets built ONLY from notification types the verified backend emits. */
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'payment_due', label: 'Payment due' },
  { value: 'expired', label: 'Expired' },
] as const
type FilterValue = (typeof FILTERS)[number]['value']

function matchesFilter(n: AppNotification, filter: FilterValue): boolean {
  if (filter === 'all') return true
  if (filter === 'unread') return !n.is_read
  return n.type === filter
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { refreshUnread } = useNotifications()

  const [rows, setRows] = useState<AppNotification[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<FilterValue>('all')
  const [visible, setVisible] = useState(NOTIFICATIONS_PAGE_SIZE)
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set())
  const [markingAll, setMarkingAll] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    const result = await notificationsService.listNotifications(false)
    if (result.error || !result.data) {
      setRows(null)
      setError(result.error ?? 'Unable to load your notifications right now.')
    } else {
      setRows(result.data)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Reset the window when switching filters.
  useEffect(() => {
    setVisible(NOTIFICATIONS_PAGE_SIZE)
  }, [filter])

  const counts = useMemo(() => {
    const c: Record<FilterValue, number> = { all: 0, unread: 0, payment_due: 0, expired: 0 }
    for (const n of rows ?? []) {
      c.all += 1
      if (!n.is_read) c.unread += 1
      if (n.type === 'payment_due') c.payment_due += 1
      if (n.type === 'expired') c.expired += 1
    }
    return c
  }, [rows])

  const filtered = useMemo(
    () => (rows ?? []).filter((n) => matchesFilter(n, filter)),
    [rows, filter],
  )
  const shown = filtered.slice(0, visible)

  /** Optimistically flip one row to read; roll back on failure. */
  async function markRead(n: AppNotification) {
    if (n.is_read || busyIds.has(n.notification_id)) return
    setBusyIds((prev) => new Set(prev).add(n.notification_id))
    setRows((prev) =>
      prev ? prev.map((r) => (r.notification_id === n.notification_id ? { ...r, is_read: true } : r)) : prev,
    )
    const result = await notificationsService.markNotificationRead(n.notification_id)
    setBusyIds((prev) => {
      const next = new Set(prev)
      next.delete(n.notification_id)
      return next
    })
    if (result.error) {
      setRows((prev) =>
        prev
          ? prev.map((r) =>
              r.notification_id === n.notification_id ? { ...r, is_read: false } : r,
            )
          : prev,
      )
      toast.error(result.error)
    }
    void refreshUnread()
  }

  /** Open = mark read where appropriate, then go to the member when linked. */
  function openNotification(n: AppNotification) {
    if (!n.is_read) void markRead(n)
    if (n.member_id) navigate(`/members/${n.member_id}`)
  }

  async function markAllRead() {
    if (!rows || markingAll) return
    const unreadIds = rows.filter((n) => !n.is_read).map((n) => n.notification_id)
    if (unreadIds.length === 0) return
    setMarkingAll(true)
    // Optimistic: everything read.
    setRows((prev) => (prev ? prev.map((r) => ({ ...r, is_read: true })) : prev))
    const result = await notificationsService.markAllNotificationsRead(unreadIds)
    setMarkingAll(false)
    if (result.error) {
      toast.error('Some notifications could not be updated. Refreshing the list…')
      void load()
    } else {
      toast.success('All notifications marked as read.')
    }
    void refreshUnread()
  }

  const emptyMeta: Record<FilterValue, { icon: typeof Bell; title: string; description: string }> = {
    all: {
      icon: Bell,
      title: "You're all caught up.",
      description: 'Payment-due, expiry and renewal alerts from your workspace will land here.',
    },
    unread: {
      icon: CheckCheck,
      title: 'No unread notifications.',
      description: 'Everything in your stream has been read.',
    },
    payment_due: {
      icon: Wallet,
      title: 'No payment due notifications.',
      description: 'Renewal reminders appear the day before a membership ends.',
    },
    expired: {
      icon: AlertTriangle,
      title: 'No expired notifications.',
      description: 'Expiry alerts appear on a membership’s end date.',
    },
  }
  const empty = emptyMeta[filter]

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Notifications</h2>
          <p className="mt-1 text-[13px] text-zinc-500">
            {counts.unread > 0 ? (
              <>
                <span className="font-semibold text-brand-300">{counts.unread} unread</span>
                <span> of {counts.all} total — newest first</span>
              </>
            ) : rows ? (
              `${counts.all} total — everything is read`
            ) : (
              'Loading your stream…'
            )}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void markAllRead()}
          disabled={counts.unread === 0 || markingAll || rows === null}
          loading={markingAll}
          loadingText="Marking…"
        >
          <CheckCheck className="h-4 w-4" aria-hidden />
          Mark all as read
        </Button>
      </div>

      {error && (
        <Card className="flex items-start justify-between gap-4 p-5" role="alert">
          <p className="text-sm text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="shrink-0 rounded text-[13px] font-medium text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            Retry
          </button>
        </Card>
      )}

      {/* Filter bar */}
      <div role="tablist" aria-label="Filter notifications" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = filter === f.value
          return (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.value)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                active
                  ? 'border-brand-500/35 bg-brand-500/[0.12] text-brand-200'
                  : 'border-white/[0.08] bg-ink-850/60 text-zinc-400 hover:border-white/[0.14] hover:text-zinc-200',
              )}
            >
              {f.label}
              <span className={cn('ml-1.5 text-[11px]', active ? 'text-brand-300/80' : 'text-zinc-600')}>
                {counts[f.value]}
              </span>
            </button>
          )
        })}
      </div>

      {/* List */}
      <Card className="overflow-hidden p-0">
        {rows === null && !error ? (
          <ul className="divide-y divide-white/[0.05]">
            {Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3 px-5 py-4">
                <Skeleton className="h-9 w-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-1/3" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
              </li>
            ))}
          </ul>
        ) : shown.length === 0 ? (
          <EmptyState icon={empty.icon} title={empty.title} description={empty.description} />
        ) : (
          <>
            <ul className="divide-y divide-white/[0.05]">
              {shown.map((n) => (
                <NotificationRow
                  key={n.notification_id}
                  notification={n}
                  busy={busyIds.has(n.notification_id)}
                  onOpen={openNotification}
                  onMarkRead={(row) => void markRead(row)}
                />
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-3">
              <p className="text-[12px] text-zinc-600">
                Showing {shown.length} of {filtered.length}
                {filter !== 'all' ? ` (${counts.all} total)` : ''}
              </p>
              {filtered.length > visible && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setVisible((v) => v + NOTIFICATIONS_PAGE_SIZE)}
                >
                  Load more
                </Button>
              )}
            </div>
          </>
        )}
      </Card>
    </div>
  )
}
