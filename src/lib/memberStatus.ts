import { EXPIRING_SOON_DAYS, CURRENCY_CODE } from './constants'
import { daysFromToday } from './dates'
import type { DerivedMemberStatus, PaymentState } from '../types'

/**
 * Derived display logic — pure functions computed from backend dates.
 *
 * These mirror the backend's own date conventions (see get_current_membership:
 * active when start ≤ today ≤ end, expired when end < today). No state is
 * stored locally; dates always come from Supabase rows.
 */

export function deriveMemberStatus(
  memberStatus: 'active' | 'inactive',
  latestEndDate: string | null,
): DerivedMemberStatus {
  if (memberStatus === 'inactive') return 'inactive'
  if (!latestEndDate) return 'none'
  const days = daysFromToday(latestEndDate)
  if (days < 0) return 'expired'
  if (days <= EXPIRING_SOON_DAYS) return 'expiring'
  return 'active'
}

export const DERIVED_STATUS_META: Record<
  DerivedMemberStatus,
  { label: string; tone: 'brand' | 'amber' | 'rose' | 'neutral' }
> = {
  active: { label: 'Active', tone: 'brand' },
  expiring: { label: 'Expiring Soon', tone: 'amber' },
  expired: { label: 'Expired', tone: 'rose' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  none: { label: 'No Plan', tone: 'neutral' },
}

/**
 * Effective payment state for a membership, derived exactly like the backend
 * aggregates: sum of payments recorded as 'paid' or 'partial' against the fee.
 */
export function derivePaymentState(
  feeAmount: number | null,
  collectedAmount: number,
): PaymentState {
  if (feeAmount === null) return 'none'
  if (feeAmount <= 0) return 'paid'
  if (collectedAmount >= feeAmount) return 'paid'
  if (collectedAmount > 0) return 'partial'
  return 'pending'
}

export const PAYMENT_STATE_META: Record<
  PaymentState,
  { label: string; tone: 'brand' | 'amber' | 'rose' | 'neutral' }
> = {
  paid: { label: 'Paid', tone: 'brand' },
  partial: { label: 'Partial', tone: 'amber' },
  pending: { label: 'Pending', tone: 'rose' },
  none: { label: '—', tone: 'neutral' },
}

export const DB_PAYMENT_STATUS_META: Record<
  'paid' | 'pending' | 'partial',
  { label: string; tone: 'brand' | 'amber' | 'rose' | 'neutral' }
> = {
  paid: { label: 'Paid', tone: 'brand' },
  partial: { label: 'Partial', tone: 'amber' },
  pending: { label: 'Pending', tone: 'rose' },
}

const moneyFormatter = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: CURRENCY_CODE,
  maximumFractionDigits: 2,
})

export function formatMoney(amount: number | string | null | undefined): string {
  const value = Number(amount ?? 0)
  if (Number.isNaN(value)) return '—'
  return moneyFormatter.format(value)
}

/** Mask a government ID: shows only the last 4 characters. */
export function maskGovernmentId(value: string | null): string {
  if (!value) return '—'
  const clean = value.trim()
  if (clean.length <= 4) return '••••'
  return `•••• •••• ${clean.slice(-4)}`
}
