import { supabase } from '../lib/supabase'
import { RPC } from '../lib/constants'
import type { PaymentMethod, PaymentStatus, PaymentType, ServiceResult } from '../types'

/**
 * Payments service.
 *
 * Reads: RLS-scoped PostgREST on payments (member embedded; membership+plan
 * embedded for context) with server-side filters, sorting and pagination.
 * The "Today / Pending" aggregates reuse the EXISTING get_dashboard_stats RPC;
 * the month collection is a bounded client-side sum (see note in the report).
 */

export interface PaymentListRow {
  id: string
  member_id: string
  membership_id: string | null
  amount: number
  payment_date: string
  payment_method: PaymentMethod
  payment_type: PaymentType
  payment_status: PaymentStatus
  notes: string | null
  member: { id: string; member_code: string; name: string; phone: string }
  membership: {
    id: string
    start_date: string
    end_date: string
    plan_name: string | null
  } | null
}

export type PaymentSort = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc'

export interface PaymentsQuery {
  search: string
  status: 'all' | PaymentStatus
  method: 'all' | PaymentMethod
  /** 'YYYY-MM-DD' inclusive bounds on payment_date. */
  from?: string
  to?: string
  sort: PaymentSort
  page: number // 0-based
  pageSize: number
}

export const PAYMENTS_PAGE_SIZE = 20

function mapError(context: string, err: { message: string; code?: string }): string {
  console.error(`[payments.service] ${context} failed:`, err)
  const m = (err.message || '').toLowerCase()
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.'
  }
  if (m.includes('jwt') || m.includes('token') && m.includes('expired')) {
    return 'Your session has expired. Please log in again.'
  }
  if (err.code === '42501' || m.includes('row-level security')) {
    return 'You are not allowed to view these payments.'
  }
  return 'Unable to load payments. Please try again.'
}

function sanitizeSearch(raw: string): string {
  return raw.replace(/[%_,().\\]/g, ' ').trim()
}

interface PaymentJoinRow {
  id: string
  member_id: string
  membership_id: string | null
  amount: number
  payment_date: string
  payment_method: PaymentMethod
  payment_type: PaymentType
  payment_status: PaymentStatus
  notes: string | null
  members: { id: string; member_code: string; name: string; phone: string } | null
  memberships: {
    id: string
    start_date: string
    end_date: string
    plans: { name: string } | null
  } | null
}

const SELECT = `
  id, member_id, membership_id, amount, payment_date, payment_method, payment_type, payment_status, notes,
  members!inner ( id, member_code, name, phone ),
  memberships ( id, start_date, end_date, plans ( name ) )
` as const

export async function listPayments(query: PaymentsQuery): Promise<
  ServiceResult<{ rows: PaymentListRow[]; total: number }>
> {
  const q = sanitizeSearch(query.search)

  let request = supabase
    .from('payments')
    .select(SELECT, { count: 'exact' })
    .range(query.page * query.pageSize, (query.page + 1) * query.pageSize - 1)

  // Search needs the !inner member embed so the filter applies in SQL.
  if (q) {
    request = request.or(
      `name.ilike.%${q}%,phone.ilike.%${q}%,member_code.ilike.%${q}%`,
      { referencedTable: 'members' },
    )
  }
  if (query.status !== 'all') request = request.eq('payment_status', query.status)
  if (query.method !== 'all') request = request.eq('payment_method', query.method)
  if (query.from) request = request.gte('payment_date', `${query.from}T00:00:00`)
  if (query.to) request = request.lte('payment_date', `${query.to}T23:59:59.999`)

  switch (query.sort) {
    case 'oldest':
      request = request.order('payment_date', { ascending: true })
      break
    case 'amount_desc':
      request = request.order('amount', { ascending: false })
      break
    case 'amount_asc':
      request = request.order('amount', { ascending: true })
      break
    default:
      request = request.order('payment_date', { ascending: false })
  }
  // Stable tiebreaker for pagination
  request = request.order('id', { ascending: false })

  const { data, count, error } = await request.returns<PaymentJoinRow[]>()
  if (error) return { data: null, error: mapError('list', error) }

  const rows: PaymentListRow[] = (data ?? [])
    .filter((row) => row.members !== null)
    .map((row) => ({
      id: row.id,
      member_id: row.member_id,
      membership_id: row.membership_id,
      amount: Number(row.amount),
      payment_date: row.payment_date,
      payment_method: row.payment_method,
      payment_type: row.payment_type,
      payment_status: row.payment_status,
      notes: row.notes,
      member: row.members as PaymentListRow['member'],
      membership: row.memberships
        ? {
            id: row.memberships.id,
            start_date: row.memberships.start_date,
            end_date: row.memberships.end_date,
            plan_name: row.memberships.plans?.name ?? null,
          }
        : null,
    }))

  return { data: { rows, total: count ?? rows.length }, error: null }
}

export interface PaymentOverviewStats {
  today: number | null
  month: number | null
  pending: number | null
}

/**
 * Overview cards. Today + pending reuse the EXISTING get_dashboard_stats RPC
 * (single source of statistics truth). This-month sum reads at most one page
 * of current-month rows and adds them client-side — see the Phase 3 report
 * for the dedicated aggregate RPC recommended at larger volumes.
 */
export async function getPaymentOverviewStats(): Promise<PaymentOverviewStats> {
  const [statsResult, monthResult] = await Promise.all([
    supabase.rpc(RPC.getDashboardStats),
    supabase
      .from('payments')
      .select('amount')
      .in('payment_status', ['paid', 'partial'])
      .gte('payment_date', monthStartISO())
      .returns<Array<{ amount: number }>>(),
  ])

  let today: number | null = null
  let pending: number | null = null
  if (!statsResult.error && statsResult.data) {
    const raw = statsResult.data as Record<string, unknown>
    today = Number(raw.today_collection ?? 0)
    pending = Number(raw.pending_amount ?? 0)
  } else if (statsResult.error) {
    console.error('[payments.service] stats failed:', statsResult.error)
  }

  let month: number | null = null
  if (!monthResult.error && monthResult.data) {
    month = monthResult.data.reduce((sum, row) => sum + Number(row.amount), 0)
  } else if (monthResult.error) {
    console.error('[payments.service] month sum failed:', monthResult.error)
  }

  return { today, month, pending }
}

function monthStartISO(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}-01T00:00:00`
}
