import { Check, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { formatDateTime, timeAgo } from '../../lib/dates'
import { notificationKindMeta, UnreadDot } from './notificationMeta'
import type { AppNotification } from '../../services/notifications.service'

/**
 * Shared notification row — used by the bell dropdown, the dashboard alerts
 * panel and the notifications page so the whole surface reads identically.
 *
 * `dense`  = compact row (dropdown / dashboard panel)
 * `detail` = full-width row with message and due-date line (/notifications)
 */

const KIND_TONE_BG: Record<string, string> = {
  amber: 'bg-amber-400/[0.05]',
  rose: 'bg-rose-500/[0.05]',
  neutral: 'bg-brand-500/[0.05]',
}

export function NotificationRow({
  notification,
  dense = false,
  busy = false,
  onOpen,
  onMarkRead,
}: {
  notification: AppNotification
  dense?: boolean
  busy?: boolean
  /** Open = mark read (if unread) + navigate to the member when one is linked. */
  onOpen: (n: AppNotification) => void
  onMarkRead: (n: AppNotification) => void
}) {
  const meta = notificationKindMeta(notification.type)
  const unread = !notification.is_read

  const main: ReactNode = (
    <>
      <span
        aria-hidden
        className={cn(
          'flex shrink-0 items-center justify-center rounded-lg border',
          dense ? 'h-8 w-8' : 'h-9 w-9',
          meta.well,
        )}
      >
        <meta.Icon className={cn(dense ? 'h-3.5 w-3.5' : 'h-4 w-4', meta.icon)} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              'truncate text-[13px]',
              unread ? 'font-semibold text-zinc-100' : 'font-medium text-zinc-400',
            )}
          >
            {notification.title}
          </span>
          {unread && <UnreadDot tone={meta.tone} />}
        </span>
        <span className={cn('mt-0.5 block text-[12px] leading-snug text-zinc-500', dense ? 'line-clamp-2' : undefined)}>
          {notification.message}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-600">
          <span className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-px font-medium tracking-wide">
            {meta.label}
          </span>
          {notification.member_name && (
            <span className="max-w-[160px] truncate">{notification.member_name}</span>
          )}
          <span title={formatDateTime(notification.created_at)}>{timeAgo(notification.created_at)}</span>
          {!dense && notification.due_date && (
            <span>
              · Due {new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(
                new Date(notification.due_date + 'T00:00:00'),
              )}
            </span>
          )}
        </span>
      </span>
    </>
  )

  return (
    <li
      className={cn(
        'flex items-center gap-3 transition-colors duration-150',
        dense ? 'px-4 py-3' : 'px-5 py-4',
        unread && KIND_TONE_BG[meta.tone],
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(notification)}
        aria-label={
          notification.member_id
            ? `Open notification: ${notification.title} for ${notification.member_name ?? 'member'}`
            : `Open notification: ${notification.title}`
        }
        className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded-lg"
      >
        {main}
      </button>
      <span className="flex shrink-0 items-center gap-1">
        {unread && (
          <button
            type="button"
            onClick={() => onMarkRead(notification)}
            disabled={busy}
            aria-label="Mark as read"
            title="Mark as read"
            className="rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.06] hover:text-brand-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-40"
          >
            <Check className="h-4 w-4" aria-hidden />
          </button>
        )}
        {notification.member_id && (
          <ChevronRight className="h-4 w-4 text-zinc-600" aria-hidden />
        )}
      </span>
    </li>
  )
}
