import { Badge } from '../ui/Card'
import {
  DERIVED_STATUS_META,
  DB_PAYMENT_STATUS_META,
  PAYMENT_STATE_META,
} from '../../lib/memberStatus'
import type { DerivedMemberStatus, PaymentState, PaymentStatus } from '../../types'

/** Member status chip — consistent visual language across the whole app. */
export function MemberStatusChip({ status }: { status: DerivedMemberStatus }) {
  const meta = DERIVED_STATUS_META[status]
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}

/** Effective payment state of a membership (paid / partial / pending). */
export function PaymentStateChip({ state }: { state: PaymentState }) {
  const meta = PAYMENT_STATE_META[state]
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}

/** Payment status as recorded on a payment row. */
export function PaymentStatusChip({ status }: { status: PaymentStatus }) {
  const meta = DB_PAYMENT_STATUS_META[status]
  return <Badge tone={meta.tone}>{meta.label}</Badge>
}

/** Membership state used in history tables (includes upcoming/cancelled). */
export function MembershipStatusChip({
  dbStatus,
  activeDisplay,
}: {
  dbStatus: 'active' | 'expired' | 'cancelled'
  /** Date-derived refinement for rows still marked active in the DB. */
  activeDisplay: 'active' | 'expired' | 'upcoming'
}) {
  if (dbStatus === 'cancelled') return <Badge tone="neutral">Cancelled</Badge>
  if (dbStatus === 'expired') return <Badge tone="rose">Expired</Badge>
  if (activeDisplay === 'expired') return <Badge tone="rose">Expired</Badge>
  if (activeDisplay === 'upcoming') return <Badge tone="amber">Upcoming</Badge>
  return <Badge tone="brand">Active</Badge>
}
