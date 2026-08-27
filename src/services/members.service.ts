import { supabase } from '../lib/supabase'
import { MEMBERS_FETCH_CHUNK, MEMBERS_PAGE_SIZE, RPC } from '../lib/constants'
import { deriveMemberStatus, derivePaymentState } from '../lib/memberStatus'
import { membershipEndPreview } from '../lib/dates'
import { logActivity } from './operations.service'
import type {
  ActivePlan,
  CurrentMembershipRow,
  DirectoryMembershipSummary,
  DirectoryRow,
  MemberListItem,
  MemberProfileResponse,
  PaymentMethod,
  PaymentState,
  PaymentStatus,
  ServiceResult,
} from '../types'

/**
 * Members service.
 *
 * Reads: RLS-scoped PostgREST on members/memberships/payments (tenant isolation
 * enforced by existing policies) + the existing getter RPCs for the profile.
 * Writes: EXCLUSIVELY via the existing SECURITY DEFINER RPCs — the client
 * never inserts members/memberships/payments directly and never sends an
 * owner_id; create_member validates p_business_id against business_users.
 */

// ── Error mapping (backend raises plain-language ERROR exceptions) ──────────

function mapError(context: string, err: { message: string; code?: string }): string {
  console.error(`[members.service] ${context} failed:`, err)
  const m = (err.message || '').toLowerCase()
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.'
  }
  if (m.includes('jwt') || m.includes('token') && m.includes('expired')) {
    return 'Your session has expired. Please log in again.'
  }
  if (m.includes('access denied') || m.includes('do not have access')) {
    return 'You do not have access to this record.'
  }
  if (m.includes('member not found')) return 'Member not found.'
  if (m.includes('plan not found') || m.includes('inactive')) return 'That plan is no longer available.'
  if (m.includes('name is required')) return 'Member name is required.'
  if (m.includes('phone number is required')) return 'Phone number is required.'
  if (err.code === '42501' || m.includes('row-level security')) {
    return 'You are not allowed to perform this action.'
  }
  return 'Something went wrong. Please try again.'
}

/** Escape user input before it goes into a PostgREST `.or(...)` string. */
function sanitizeSearch(raw: string): string {
  return raw.replace(/[%_,().\\"]/g, ' ').trim().slice(0, 80)
}

// ── Types ───────────────────────────────────────────────────────────────────

export type DirectoryFilter = 'all' | 'active' | 'expiring' | 'expired' | 'inactive'
export type DirectorySort = 'name' | 'newest' | 'updated' | 'expiry'

const LIST_SELECT =
  'id,member_code,name,phone,photo_url,status,created_at,updated_at' as const

const SORT_COLUMNS: Record<Exclude<DirectorySort, 'expiry'>, { col: string; asc: boolean }> = {
  name: { col: 'name', asc: true },
  newest: { col: 'created_at', asc: false },
  updated: { col: 'updated_at', asc: false },
}

// ── Enrichment: latest membership + payment state for a batch of members ────

interface MembershipJoinRow {
  member_id: string
  id: string
  start_date: string
  end_date: string
  fee_amount: number
  plan_id: string | null
  plans: { name: string } | null
}

interface PaymentJoinRow {
  membership_id: string
  amount: number
  payment_status: PaymentStatus
}

async function enrichRows(members: MemberListItem[]): Promise<DirectoryRow[]> {
  if (members.length === 0) return []
  const ids = members.map((m) => m.id)

  // Latest membership per member (ordered end_date DESC → first per member wins).
  const { data: mships, error: mErr } = await supabase
    .from('memberships')
    .select('member_id,id,start_date,end_date,fee_amount,plan_id,plans(name)')
    .in('member_id', ids)
    .order('end_date', { ascending: false })
    .returns<MembershipJoinRow[]>()

  if (mErr) console.error('[members.service] membership enrich failed:', mErr)

  const latestByMember = new Map<string, DirectoryMembershipSummary & { plan_id: string | null }>()
  for (const row of mships ?? []) {
    if (!latestByMember.has(row.member_id)) {
      latestByMember.set(row.member_id, {
        id: row.id,
        start_date: row.start_date,
        end_date: row.end_date,
        fee_amount: Number(row.fee_amount),
        plan_name: row.plans?.name ?? null,
        plan_id: row.plan_id,
      })
    }
  }

  // Collected amount per membership (paid + partial), like the backend sums.
  const mshipIds = Array.from(latestByMember.values()).map((m) => m.id)
  const collectedByMship = new Map<string, number>()
  if (mshipIds.length > 0) {
    const { data: pays, error: pErr } = await supabase
      .from('payments')
      .select('membership_id,amount,payment_status')
      .in('membership_id', mshipIds)
      .in('payment_status', ['paid', 'partial'])
      .returns<PaymentJoinRow[]>()

    if (pErr) console.error('[members.service] payment enrich failed:', pErr)
    for (const p of pays ?? []) {
      if (!p.membership_id) continue
      collectedByMship.set(
        p.membership_id,
        (collectedByMship.get(p.membership_id) ?? 0) + Number(p.amount),
      )
    }
  }

  return members.map((member) => {
    const latest = latestByMember.get(member.id) ?? null
    const derivedStatus = deriveMemberStatus(member.status, latest?.end_date ?? null)
    const paymentState: PaymentState = latest
      ? derivePaymentState(latest.fee_amount, collectedByMship.get(latest.id) ?? 0)
      : 'none'
    return { member, membership: latest, derivedStatus, paymentState }
  })
}

function applyFilter(rows: DirectoryRow[], filter: DirectoryFilter): DirectoryRow[] {
  if (filter === 'all') return rows
  if (filter === 'inactive') return rows.filter((r) => r.derivedStatus === 'inactive')
  return rows.filter((r) => r.derivedStatus === filter)
}

// ── Public API ──────────────────────────────────────────────────────────────

/** Header count: total members matching the search (any status; archived excluded). */
export async function countMembers(search: string): Promise<number | null> {
  const q = sanitizeSearch(search)
  let query = supabase
    .from('members')
    .select('id', { count: 'exact', head: true })
    .is('archived_at', null)
  if (q) {
    query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%,member_code.ilike.%${q}%`)
  }
  const { count, error } = await query
  if (error) {
    console.error('[members.service] count failed:', error)
    return null
  }
  return count
}

/**
 * Streaming directory page fetch.
 *
 * Gathers `limit` rows matching the filter, scanning the members table in
 * server-side sort order in chunks of MEMBERS_FETCH_CHUNK (derived statuses —
 * active/expiring/expired — are computed from backend dates, so they must be
 * filtered after enrichment). Returns an opaque cursor for "load more".
 */
export interface DirectoryPage {
  rows: DirectoryRow[]
  cursor: number // absolute offset scanned so far in the ordered universe
  exhausted: boolean
}

export async function fetchDirectoryPage(options: {
  search: string
  filter: DirectoryFilter
  sort: Exclude<DirectorySort, 'expiry'>
  cursor: number // 0-based offset into the ordered universe
  limit?: number
}): Promise<ServiceResult<DirectoryPage>> {
  const { search, filter, sort } = options
  const target = options.limit ?? MEMBERS_PAGE_SIZE
  const { col, asc } = SORT_COLUMNS[sort]

  const q = sanitizeSearch(search)
  const rows: DirectoryRow[] = []
  let cursor = options.cursor

  try {
    while (rows.length < target) {
      let query = supabase
        .from('members')
        .select(LIST_SELECT)
        // Archived members never appear in the live directory (they live in /archive).
        .is('archived_at', null)
        .order(col, { ascending: asc })
        .order('id', { ascending: asc }) // stable tiebreaker
        .range(cursor, cursor + MEMBERS_FETCH_CHUNK - 1)

      if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%,member_code.ilike.%${q}%`)
      // 'inactive' is stored on the member row → filter it in the database.
      if (filter === 'inactive') query = query.eq('status', 'inactive')

      const { data, error } = await query.returns<MemberListItem[]>()
      if (error) return { data: null, error: mapError('directory', error) }
      const chunk = data ?? []
      cursor += chunk.length
      if (chunk.length === 0) break

      const enriched = await enrichRows(chunk)
      rows.push(...applyFilter(enriched, filter === 'inactive' ? 'all' : filter))
      if (chunk.length < MEMBERS_FETCH_CHUNK) break // universe exhausted
    }

    return {
      data: { rows: rows.slice(0, target * 2), cursor, exhausted: rows.length < target },
      error: null,
    }
  } catch (err) {
    return { data: null, error: mapError('directory', err as { message: string }) }
  }
}

/**
 * Expiry-sorted directory — streams the memberships table ordered by
 * end_date (member embedded), keeping the FIRST row per member (= their
 * latest end date: monotonic, exactly correct).
 */
export async function fetchDirectoryByExpiry(options: {
  search: string
  filter: DirectoryFilter
  cursor: number
  limit?: number
  seenIds: ReadonlySet<string>
}): Promise<ServiceResult<DirectoryPage & { seenIds: string[] }>> {
  const { search, filter } = options
  const target = options.limit ?? MEMBERS_PAGE_SIZE
  const q = sanitizeSearch(search)

  const rows: DirectoryRow[] = []
  const seen = new Set(options.seenIds)
  let cursor = options.cursor
  let exhausted = false

  interface StreamRow {
    member_id: string
    id: string
    start_date: string
    end_date: string
    fee_amount: number
    plan_id: string | null
    plans: { name: string } | null
    members: MemberListItem | null
  }

  try {
    while (rows.length < target && !exhausted) {
      let query = supabase
        .from('memberships')
        .select(
          'member_id,id,start_date,end_date,fee_amount,plan_id,plans(name),members!inner(id,member_code,name,phone,photo_url,status,created_at,updated_at)',
        )
        .order('end_date', { ascending: false })
        .order('id', { ascending: false })
        .range(cursor, cursor + MEMBERS_FETCH_CHUNK - 1)

      if (q) {
        query = query.or(
          `name.ilike.%${q}%,phone.ilike.%${q}%,member_code.ilike.%${q}%`,
          { referencedTable: 'members' },
        )
      }
      // Exclude archived members even though they're joined through memberships.
      query = query.is('members.archived_at', null)

      const { data, error } = await query.returns<StreamRow[]>()
      if (error) return { data: null, error: mapError('directory-expiry', error) }
      const chunk = data ?? []
      cursor += chunk.length
      if (chunk.length < MEMBERS_FETCH_CHUNK) exhausted = true
      if (chunk.length === 0) break

      const fresh: { member: MemberListItem; membership: DirectoryMembershipSummary }[] = []
      for (const row of chunk) {
        if (!row.members || seen.has(row.member_id)) continue
        seen.add(row.member_id)
        fresh.push({
          member: row.members,
          membership: {
            id: row.id,
            start_date: row.start_date,
            end_date: row.end_date,
            fee_amount: Number(row.fee_amount),
            plan_name: row.plans?.name ?? null,
          },
        })
      }

      if (fresh.length > 0) {
        const mshipIds = fresh.map((f) => f.membership.id)
        const collectedByMship = new Map<string, number>()
        const { data: pays } = await supabase
          .from('payments')
          .select('membership_id,amount,payment_status')
          .in('membership_id', mshipIds)
          .in('payment_status', ['paid', 'partial'])
          .returns<PaymentJoinRow[]>()
        for (const p of pays ?? []) {
          if (!p.membership_id) continue
          collectedByMship.set(
            p.membership_id,
            (collectedByMship.get(p.membership_id) ?? 0) + Number(p.amount),
          )
        }

        for (const { member, membership } of fresh) {
          const derivedStatus = deriveMemberStatus(member.status, membership.end_date)
          rows.push({
            member,
            membership,
            derivedStatus,
            paymentState: derivePaymentState(
              membership.fee_amount,
              collectedByMship.get(membership.id) ?? 0,
            ),
          })
        }
      }
    }

    const filtered = applyFilter(rows, filter)
    return {
      data: {
        rows: filtered.slice(0, target * 2),
        cursor,
        exhausted,
        seenIds: Array.from(seen),
      },
      error: null,
    }
  } catch (err) {
    return { data: null, error: mapError('directory-expiry', err as { message: string }) }
  }
}

// ── Profile (existing getter RPCs) ──────────────────────────────────────────

export async function getMemberProfile(
  memberId: string,
): Promise<ServiceResult<MemberProfileResponse>> {
  const { data, error } = await supabase
    .rpc(RPC.getMemberProfile, { p_member_id: memberId })
    .single()

  if (error) return { data: null, error: mapError('profile', error) }
  return { data: data as MemberProfileResponse, error: null }
}

/**
 * Lean single-member read for the EDIT form — pulls only the editable fields
 * (no membership/payment history). RLS-scoped to the caller's business;
 * returns a friendly error when the id is missing or not accessible.
 */
export interface EditableMember {
  id: string
  name: string
  phone: string
  address: string | null
  government_id: string | null
  photo_url: string | null
}

export async function getMemberForEdit(
  memberId: string,
): Promise<ServiceResult<EditableMember>> {
  const { data, error } = await supabase
    .from('members')
    .select('id,name,phone,address,government_id,photo_url')
    .eq('id', memberId)
    .maybeSingle()

  if (error) return { data: null, error: mapError('load member', error) }
  if (!data) return { data: null, error: 'Member not found.' }
  return { data: data as EditableMember, error: null }
}

export async function getCurrentMembership(
  memberId: string,
): Promise<CurrentMembershipRow | null> {
  const { data, error } = await supabase
    .rpc(RPC.getCurrentMembership, { p_member_id: memberId })
    .maybeSingle()
  if (error) {
    console.error('[members.service] current membership failed:', error)
    return null
  }
  if (!data) return null
  const row = data as CurrentMembershipRow
  return { ...row, fee_amount: Number(row.fee_amount), days_remaining: Number(row.days_remaining) }
}

// ── Mutations (existing secure RPCs) ────────────────────────────────────────

export async function createMember(input: {
  businessId: string
  name: string
  phone: string
  address: string | null
  governmentId: string | null
  photoPath: string | null
}): Promise<ServiceResult<string>> {
  const { data, error } = await supabase.rpc(RPC.createMember, {
    p_business_id: input.businessId,
    p_name: input.name,
    p_phone: input.phone,
    p_address: input.address,
    p_government_id: input.governmentId,
    p_photo_url: input.photoPath,
  })
  if (error) return { data: null, error: mapError('create member', error) }
  return { data: data as string, error: null }
}

export async function createMembership(input: {
  memberId: string
  planId: string
  startDate: string // 'YYYY-MM-DD'
}): Promise<ServiceResult<string>> {
  const { data, error } = await supabase.rpc(RPC.createMembership, {
    p_member_id: input.memberId,
    p_plan_id: input.planId,
    p_start_date: input.startDate,
  })
  if (error) return { data: null, error: mapError('create membership', error) }
  return { data: data as string, error: null }
}

export async function createPayment(input: {
  memberId: string
  membershipId: string
  amount: number
  method: PaymentMethod
  status: PaymentStatus
  notes: string | null
}): Promise<ServiceResult<string>> {
  const { data, error } = await supabase.rpc(RPC.createPayment, {
    p_member_id: input.memberId,
    p_membership_id: input.membershipId,
    p_amount: input.amount,
    p_payment_method: input.method,
    p_payment_status: input.status,
    p_notes: input.notes,
  })
  if (error) return { data: null, error: mapError('create payment', error) }
  return { data: data as string, error: null }
}

export async function createExternalPayment(input: {
  memberId: string
  membershipId: string
  amount: number
  method: PaymentMethod
  status: PaymentStatus
  paymentDate: string
  notes: string | null
}): Promise<ServiceResult<string>> {
  const { data, error } = await supabase.rpc(RPC.createExternalPayment, {
    p_member_id: input.memberId,
    p_membership_id: input.membershipId,
    p_amount: input.amount,
    p_payment_method: input.method,
    p_payment_status: input.status,
    p_payment_date: input.paymentDate,
    p_notes: input.notes,
  })
  if (error) return { data: null, error: mapError('create external payment', error) }
  // Activity logging is best-effort and never blocks a successful payment.
  const businessResult = await supabase.from('members').select('business_id,name').eq('id', input.memberId).single()
  if (!businessResult.error && businessResult.data) {
    void logActivity(businessResult.data.business_id, 'create', 'payment', data as string, `External payment recorded for ${businessResult.data.name} — ₹${input.amount}`)
  }
  return { data: data as string, error: null }
}

export async function updateMember(input: {
  memberId: string
  name: string
  phone: string
  address: string | null
  governmentId: string | null
  /** Omit/undefined = keep existing photo. '' = cleared (backend COALESCE can't accept null). */
  photoPath?: string
}): Promise<string | null> {
  const { error } = await supabase.rpc(RPC.updateMember, {
    p_member_id: input.memberId,
    p_name: input.name,
    p_phone: input.phone,
    p_address: input.address,
    p_government_id: input.governmentId,
    p_photo_url: input.photoPath ?? null,
  })
  if (error) return mapError('update member', error)
  return null
}

export async function deactivateMember(memberId: string): Promise<string | null> {
  const { error } = await supabase.rpc(RPC.deactivateMember, { p_member_id: memberId })
  if (error) return mapError('deactivate member', error)
  return null
}

export async function renewMembership(input: {
  memberId: string
  planId: string
  amount: number
  method: PaymentMethod
  status: PaymentStatus
  notes: string | null
}): Promise<ServiceResult<string>> {
  const { data, error } = await supabase.rpc(RPC.renewMembership, {
    p_member_id: input.memberId,
    p_plan_id: input.planId,
    p_payment_amount: input.amount,
    p_payment_method: input.method,
    p_payment_status: input.status,
    p_notes: input.notes,
  })
  if (error) return { data: null, error: mapError('renew membership', error) }
  return { data: data as string, error: null }
}

/**
 * Server-side end-date preview for UI display. Falls back to identical local
 * math ONLY for rendering — the backend always recomputes on writes.
 */
export async function previewEndDate(startDate: string, plan: ActivePlan): Promise<string> {
  const { data, error } = await supabase.rpc(RPC.calcMembershipEndDate, {
    p_start_date: startDate,
    p_duration_months: plan.duration_months,
  })
  if (error || !data) {
    console.warn('[members.service] end-date preview RPC failed, using local mirror:', error)
    return membershipEndPreview(startDate, plan.duration_months)
  }
  return data as string
}
