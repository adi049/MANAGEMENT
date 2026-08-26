import { supabase } from '../lib/supabase'
import { RPC, NOTIFICATIONS_MARK_READ_BATCH } from '../lib/constants'
import type { ServiceResult } from '../types'

/**
 * Notifications service — consumes the EXISTING backend notification stream.
 *
 * Verified backend facts:
 *  - Generation happens server-side only (`generate_membership_notifications`,
 *    intended as a scheduled daily batch). The browser NEVER generates
 *    notifications and never uses timers/intervals for them.
 *  - Existing types observed: 'payment_due', 'expired'. New server types are
 *    rendered as-is (no invented enum values).
 *  - There is no dedicated "mark all read" RPC — mark-all is composed here
 *    from the existing per-notification `mark_notification_read` over the
 *    unread set. Nothing is deleted; read state only.
 */

/** Row shape of the existing get_my_notifications() RPC. */
export interface AppNotification {
  notification_id: string
  member_id: string | null
  member_name: string | null
  /** Free-text type emitted by the backend (verified values: payment_due, expired). */
  type: string
  title: string
  message: string
  due_date: string | null
  is_read: boolean
  created_at: string
}

function mapError(context: string, err: { message: string }): string {
  console.error(`[notifications.service] ${context} failed:`, err)
  const m = (err.message || '').toLowerCase()
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.'
  }
  if (m.includes('jwt')) return 'Your session has expired. Please log in again.'
  return 'Unable to load your notifications right now.'
}

/** Business-scoped notifications, newest first (existing RPC, p_only_unread supported). */
export async function listNotifications(
  onlyUnread = false,
): Promise<ServiceResult<AppNotification[]>> {
  const { data, error } = await supabase.rpc(RPC.getMyNotifications, {
    p_only_unread: onlyUnread,
  })
  if (error) return { data: null, error: mapError('list', error) }
  return { data: (data ?? []) as AppNotification[], error: null }
}

/** Server-side unread count (existing getter RPC). */
export async function getUnreadCount(): Promise<ServiceResult<number>> {
  const { data, error } = await supabase.rpc(RPC.getUnreadNotificationCount)
  if (error) return { data: null, error: mapError('unread count', error) }
  return { data: Number(data ?? 0), error: null }
}

/** Mark a single notification read (existing RPC). */
export async function markNotificationRead(
  notificationId: string,
): Promise<ServiceResult<boolean>> {
  const { data, error } = await supabase.rpc(RPC.markNotificationRead, {
    p_notification_id: notificationId,
  })
  if (error) return { data: null, error: mapError('mark read', error) }
  return { data: Boolean(data), error: null }
}

/** Partial-success result for the composed bulk read (not a ServiceResult:
 *  some rows may succeed while others fail — both facts stay visible). */
export interface MarkAllResult {
  succeeded: number
  error: string | null
}

/**
 * "Mark all read", composed from the existing single-row RPC over the provided
 * unread ids (the backend ships no bulk variant). Bounded concurrency, and it
 * only ever touches rows the caller already knows are unread.
 */
export async function markAllNotificationsRead(unreadIds: string[]): Promise<MarkAllResult> {
  let succeeded = 0
  let firstError: string | null = null
  for (let i = 0; i < unreadIds.length; i += NOTIFICATIONS_MARK_READ_BATCH) {
    const batch = unreadIds.slice(i, i + NOTIFICATIONS_MARK_READ_BATCH)
    const results = await Promise.all(batch.map((id) => markNotificationRead(id)))
    for (const r of results) {
      if (r.error) {
        if (!firstError) firstError = r.error
      } else {
        succeeded += 1
      }
    }
  }
  return { succeeded, error: firstError }
}

/**
 * After a successful renewal, resolve that member's now-stale expiry warnings
 * ('payment_due' / 'expired') by marking them read — never deleting history.
 * Best-effort: failures are logged, never surfaced over the success of the renewal.
 */
export async function resolveMemberExpiryWarnings(memberId: string): Promise<void> {
  const unread = await listNotifications(true)
  if (unread.error || !unread.data) return
  const stale = unread.data.filter(
    (n) =>
      n.member_id === memberId &&
      (n.type === 'payment_due' || n.type === 'expired') &&
      !n.is_read,
  )
  await markAllNotificationsRead(stale.map((n) => n.notification_id))
}
