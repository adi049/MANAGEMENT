import { RETENTION_DAYS_DEFAULT } from './constants'
import { toISODate } from './dates'

/**
 * Pure display math for the retention lanes. The DATABASE decides eligibility
 * (archive/delete RPCs re-check server-side); this module only renders
 * countdowns and never writes anything.
 *
 * TIMING RULE — exact mirror of the backend predicate, on purpose:
 *   SQL:   deactivated_at <= now() - (retention_days * interval '1 day')
 *   JS:    Date.now() >= deactivatedMs + retentionDays * DAY_MS
 * Both sides compare ABSOLUTE INSTANTS: Postgres interval '1 day' applied to a
 * timestamptz in the database's UTC session is exactly 24 elapsed hours, with
 * no calendar-day or DST rounding (and IST has no DST either). The previous
 * calendar-day version could mark a member eligible up to ~24h before the
 * backend would accept the archive/delete RPC. Because the RPC evaluates
 * now() at call time (never earlier than render time), instant-exact semantics
 * guarantees the UI can never enable Archive / Permanent Delete early.
 */

const DAY_MS = 86_400_000

export interface RetentionInfo {
  deactivatedAt: Date | null
  /** Whole 24-hour periods elapsed since deactivation (0 when unknown). */
  daysInactive: number
  /** Days until the exact eligibility instant (reaches 0 only when eligible). */
  daysRemaining: number
  /** YYYY-MM-DD of the eligibility instant; display-only. null while active/unknown. */
  eligibleAt: string | null
  /** Instant-exact mirror of the backend rule; RPCs re-verify on writes. */
  eligible: boolean
}

export function retentionInfo(
  deactivatedAtIso: string | null,
  retentionDays: number | undefined | null,
): RetentionInfo {
  const days = retentionDays && retentionDays >= 1 ? retentionDays : RETENTION_DAYS_DEFAULT
  const ineligible: RetentionInfo = {
    deactivatedAt: null,
    daysInactive: 0,
    daysRemaining: days,
    eligibleAt: null,
    eligible: false,
  }
  if (!deactivatedAtIso) return ineligible

  const deactivatedMs = new Date(deactivatedAtIso).getTime()
  // Never mark eligible on unparseable input.
  if (Number.isNaN(deactivatedMs)) return ineligible

  const eligibleMs = deactivatedMs + days * DAY_MS
  const nowMs = Date.now()
  const eligible = nowMs >= eligibleMs

  return {
    deactivatedAt: new Date(deactivatedMs),
    daysInactive: Math.max(0, Math.floor((nowMs - deactivatedMs) / DAY_MS)),
    daysRemaining: eligible ? 0 : Math.ceil((eligibleMs - nowMs) / DAY_MS),
    eligibleAt: toISODate(new Date(eligibleMs)),
    eligible,
  }
}
