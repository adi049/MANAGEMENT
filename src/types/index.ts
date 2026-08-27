/**
 * Shared domain types — reconciled against the VERIFIED Supabase schema
 * on 2026-08-25 (inspection results in /supabase/results).
 *
 * Do not rename fields casually: they mirror real column names.
 */

// ── Enums ───────────────────────────────────────────────────────────────────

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

export type MembershipStatus =
  | 'active'
  | 'expired'
  | 'cancelled'

export type PaymentMethod =
  | 'cash'
  | 'upi'
  | 'card'
  | 'other'

export type PaymentType =
  | 'online'
  | 'external'

export type PaymentStatus =
  | 'paid'
  | 'pending'
  | 'partial'

// ── Business ────────────────────────────────────────────────────────────────

/** public.businesses */
export interface Business {
  id: string
  name: string
  business_type: BusinessType
  phone: string | null
  email: string | null
  address: string | null
  created_at: string

  /** Inactive-member retention window in days. */
  retention_days: number
}

export interface CreateBusinessInput {
  name: string
  type: BusinessType
  phone: string
  email: string
  address: string
}

// ── Members ─────────────────────────────────────────────────────────────────

export interface Member {
  id: string
  business_id: string
  member_code: string
  name: string
  phone: string
  address: string | null
  government_id: string | null

  /** Storage object path inside the member-photos bucket. */
  photo_url: string | null

  status: MemberStatus

  /** NULL while member is active. */
  deactivated_at: string | null

  /** NULL unless member has been archived. */
  archived_at: string | null

  created_at: string
  updated_at: string
}

export type MemberListItem = Pick<
  Member,
  | 'id'
  | 'member_code'
  | 'name'
  | 'phone'
  | 'photo_url'
  | 'status'
  | 'created_at'
  | 'updated_at'
>

// ── Plans ───────────────────────────────────────────────────────────────────

export interface Plan {
  id: string
  business_id: string
  name: string
  duration_months: number
  price: number
  is_active: boolean
  created_at: string
}

/** Row returned by get_active_plans() RPC. */
export interface ActivePlan {
  plan_id: string
  name: string
  duration_months: number
  price: number
}

// ── Memberships ─────────────────────────────────────────────────────────────

export interface Membership {
  id: string
  member_id: string
  plan_id: string | null
  start_date: string
  end_date: string
  plan_duration_months: number
  fee_amount: number
  status: MembershipStatus
  created_at: string
}

// ── Payments ────────────────────────────────────────────────────────────────

/**
 * public.payments
 *
 * payment_type:
 * - online   = normal online/system payment
 * - external = manually recorded payment by owner
 */
export interface Payment {
  id: string
  member_id: string
  membership_id: string | null
  amount: number
  payment_date: string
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
    payment_type: PaymentType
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
  status: 'active' | 'expired' | 'upcoming'
  days_remaining: number
}

// ── Directory / derived client view-models ──────────────────────────────────

export type DerivedMemberStatus =
  | 'active'
  | 'expiring'
  | 'expired'
  | 'inactive'
  | 'none'

export type PaymentState =
  | 'paid'
  | 'partial'
  | 'pending'
  | 'none'

export interface DirectoryMembershipSummary {
  id: string
  start_date: string
  end_date: string
  fee_amount: number
  plan_name: string | null
}

export interface DirectoryRow {
  member: MemberListItem

  /** Latest membership by end_date. */
  membership: DirectoryMembershipSummary | null

  derivedStatus: DerivedMemberStatus
  paymentState: PaymentState
}

// ── Service contract ────────────────────────────────────────────────────────

export type ServiceResult<T> =
  | {
      data: T
      error: null
    }
  | {
      data: null
      error: string
    }