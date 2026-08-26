/**
 * Date helpers. The DATABASE is the source of truth for membership dates:
 *  - end_date = start_date + duration_months - 1 day  (calculate_membership_end_date)
 *  - renewal chains from latest end_date + 1 when still active (renew_membership)
 *
 * The local math here ONLY mirrors that convention for read-only UI previews —
 * it never feeds a write. All writes call backend functions.
 */

/** 'YYYY-MM-DD' → local Date at midnight (no timezone drift). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

/** Local Date → 'YYYY-MM-DD' (local time, not UTC). */
export function toISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

/** Add calendar months then subtract one day — mirrors the backend exactly. */
export function membershipEndPreview(startISO: string, durationMonths: number): string {
  const start = parseISODate(startISO)
  const end = new Date(start.getFullYear(), start.getMonth() + durationMonths, start.getDate())
  end.setDate(end.getDate() - 1)
  return toISODate(end)
}

/** Whole days from today until/to the given date (negative when past). */
export function daysFromToday(endISO: string): number {
  const today = parseISODate(todayISO())
  const end = parseISODate(endISO)
  return Math.round((end.getTime() - today.getTime()) / 86_400_000)
}

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parseISODate(isoDate))
}

/** '24 Aug → 23 Sep' */
export function formatDateRange(startISO: string, endISO: string): string {
  return `${formatDate(startISO)} → ${formatDate(endISO)}`
}

export function formatTimestamp(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso))
}

/** Date + short time, for notification timestamps. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

/** Compact relative phrase: 'Just now' · '12 min ago' · '3 h ago' · '2 days ago' · date. */
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const diffMin = Math.floor((Date.now() - then) / 60_000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin} min ago`
  const diffH = Math.floor(diffMin / 60)
  if (diffH < 24) return `${diffH} h ago`
  const diffD = Math.floor(diffH / 24)
  if (diffD < 7) return diffD === 1 ? 'Yesterday' : `${diffD} days ago`
  return formatTimestamp(iso)
}

/**
 * Human phrases for the current-membership card.
 * `days_remaining` is end_date − today, exactly as the backend computes it.
 */
export function membershipCountdown(daysRemaining: number): string {
  if (daysRemaining < -1) return `Expired ${Math.abs(daysRemaining)} days ago`
  if (daysRemaining === -1) return 'Expired yesterday'
  if (daysRemaining === 0) return 'Expires today'
  if (daysRemaining === 1) return 'Expires tomorrow'
  return `${daysRemaining} days remaining`
}

/** Elapsed fraction of a membership period, for the progress indicator (0–1). */
export function membershipProgress(startISO: string, endISO: string): number {
  const start = parseISODate(startISO).getTime()
  const end = parseISODate(endISO).getTime() + 86_400_000 // inclusive end day
  const now = Date.now()

  const total = end - start
  if (total <= 0) return 1
  if (now <= start) return 0
  if (now >= end) return 1
  return (now - start) / total
}

/** Short duration label: '1 month' / '3 months'. */
export function formatDuration(months: number): string {
  return months === 1 ? '1 month' : `${months} months`
}
