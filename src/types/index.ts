/**
 * Shared domain types — reconciled against the VERIFIED Supabase schema
 * on 2026-08-25 (inspection results in /supabase/results).
 *
 * Do not rename fields casually: they mirror real column names.
 */

// ── Enums (values enforced by DB CHECK constraints — keep in sync) ──────────

export type BusinessType =
  | 'library'
  | 'gym'
  | 'coaching'
  | 'training_center'
  | 'club'
  | 'academy'
  | 'coworking'
  | 'other'

export type MemberStatus = 'active' | 'inactive'
export type MembershipStatus = 'active' | 'expired' | 'cancelled'
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'other'
export type PaymentType = 'online' | 'external'
export type PaymentStatus = 'paid' | 'pending' | 'partial'

// ── Tables ──────────────────────────────────────────────────────────────────

/** public.businesses — ownership is in business_users, NOT on this table. */
export interface Business {
  id: string
  name: string
  business_type: BusinessType
  phone: string | null
  email: string | null
  address: string | null
  created_at: string
  /** Inactive-member retention window (days, >= 1). Added by the Phase 5 migration. */
  retention_days: number
}

export interface CreateBusinessInput {
  name: string
  type: BusinessType
  phone: string
  email: string
  address: string
}

export interface Member {
  id: string
  business_id: string
  member_code: string
  name: string
  phone: string
  address: string | null
  government_id: string | null
  /** Storage object PATH inside the member-photos bucket (never a public URL). '' when cleared. */
  photo_url: string | null
  status: MemberStatus
  /** Durable deactivation clock (Phase 5 migration). NULL while active. */
  deactivated_at: string | null
  /** Set when moved into the archive lane; member stays 'inactive'. NULL otherwise. */
  archived_at: string | null
  created_at: string
  updated_at: string
}

export type MemberListItem = Pick<
  Member,
  'id' | 'member_code' | 'name' | 'phone' | 'photo_url' | 'status' | 'created_at' | 'updated_at'
>

export interface Plan {
  id: string
  business_id: string
  name: string
  duration_months: number
  price: number
  is_active: boolean
  created_at: string
}

/** Row shape returned by the get_active_plans() RPC. */
export interface ActivePlan {
  plan_id: string
  name: string
  duration_months: number
  price: number
}

export interface Membership {
  id: string
  member_id: string
  plan_id: string | null
  start_date: string // date 'YYYY-MM-DD'
  end_date: string
  plan_duration_months: number
  fee_amount: number
  status: MembershipStatus
  created_at: string
}

export interface Payment {
  id: string
  member_id: string
  membership_id: string | null
  amount: number
  payment_date: string // timestamptz
  payment_method: PaymentMethod
  payment_type: PaymentType
  payment_status: PaymentStatus
  notes: string | null
  created_at: string
}

// ── RPC response shapes ─────────────────────────────────────────────────────

/** get_member_profile(p_member_id) → json */
export interface MemberProfileResponse {
  member: {
    id: string
    member_code: string
    name: string
    phone: string
    address: string | null
    government_id: string | null
    photo_url: string | null
    status: MemberStatus
    created_at: string
  }
  memberships: Array<{
    id: string
    plan_name: string | null
    start_date: string
    end_date: string
    duration_months: number
    fee_amount: number
    status: MembershipStatus
  }>
  payments: Array<{
    id: string
    membership_id: string | null
    amount: number
    payment_date: string
    payment_method: PaymentMethod
    payment_status: PaymentStatus
    notes: string | null
  }>
}

/** get_current_membership(p_member_id) → table row */
export interface CurrentMembershipRow {
  membership_id: string
  plan_name: string | null
  start_date: string
  end_date: string
  fee_amount: number
  status: 'active' | 'expired' | 'upcoming' // computed by the backend from dates
  days_remaining: number
}

// ── Directory (derived client view-models — computed from DB dates, never stored) ──

export type DerivedMemberStatus = 'active' | 'expiring' | 'expired' | 'inactive' | 'none'
export type PaymentState = 'paid' | 'partial' | 'pending' | 'none'

export interface DirectoryMembershipSummary {
  id: string
  start_date: string
  end_date: string
  fee_amount: number
  plan_name: string | null
}

export interface DirectoryRow {
  member: MemberListItem
  /** Latest membership by end_date (null = member has never had one). */
  membership: DirectoryMembershipSummary | null
  derivedStatus: DerivedMemberStatus
  paymentState: PaymentState
}

// ── Service contract ────────────────────────────────────────────────────────

export type ServiceResult<T> = { data: T; error: null } | { data: null; error: string }
