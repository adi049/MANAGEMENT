import { supabase } from '../lib/supabase'
import type { PaymentMethod, ServiceResult } from '../types'

export interface ExpenseRow {
  id: string
  title: string
  category: string
  amount: number
  expense_date: string
  payment_method: PaymentMethod
  note: string | null
  created_at: string
}

export interface CheckinRow {
  id: string
  member_id: string
  checked_in_at: string
  checked_out_at: string | null
  member: { member_code: string; name: string; phone: string }
}

export interface SeatRow {
  id: string
  seat_code: string
  status: 'available' | 'occupied' | 'reserved' | 'maintenance'
  member_id: string | null
  assigned_at: string | null
  note: string | null
  member: { member_code: string; name: string } | null
}

export interface ActivityRow {
  id: string
  action: string
  entity_type: string
  description: string
  created_at: string
}

export interface OperationSummary {
  expenses: number
  todayExpenses: number
  todayCheckins: number
  openCheckins: number
  availableSeats: number
  occupiedSeats: number
  reservedSeats: number
}

function safeError(context: string, error: { message: string; code?: string }) {
  console.error(`[operations.service] ${context} failed:`, error)
  const m = error.message.toLowerCase()
  if (m.includes('row-level security') || error.code === '42501') return 'You are not allowed to perform this action.'
  if (m.includes('duplicate') || m.includes('unique')) return 'That record already exists.'
  return error.message || `Unable to ${context}.`
}

export async function listExpenses(businessId: string): Promise<ServiceResult<ExpenseRow[]>> {
  const { data, error } = await supabase
    .from('expenses')
    .select('id,title,category,amount,expense_date,payment_method,note,created_at')
    .eq('business_id', businessId)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) return { data: null, error: safeError('load expenses', error) }
  return { data: (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as ExpenseRow[], error: null }
}

export async function createExpense(input: {
  businessId: string
  title: string
  category: string
  amount: number
  expenseDate: string
  paymentMethod: PaymentMethod
  note?: string | null
}): Promise<ServiceResult<ExpenseRow>> {
  const { data, error } = await supabase
    .from('expenses')
    .insert({
      business_id: input.businessId,
      title: input.title.trim(),
      category: input.category,
      amount: input.amount,
      expense_date: input.expenseDate,
      payment_method: input.paymentMethod,
      note: input.note?.trim() || null,
    })
    .select('id,title,category,amount,expense_date,payment_method,note,created_at')
    .single()
  if (error) return { data: null, error: safeError('save expense', error) }
  await logActivity(input.businessId, 'create', 'expense', data.id, `Expense added: ${input.title.trim()} — ₹${input.amount}`)
  return { data: { ...data, amount: Number(data.amount) } as ExpenseRow, error: null }
}

export async function deleteExpense(businessId: string, id: string): Promise<ServiceResult<null>> {
  const { error } = await supabase.from('expenses').delete().eq('business_id', businessId).eq('id', id)
  if (error) return { data: null, error: safeError('delete expense', error) }
  return { data: null, error: null }
}

export async function listCheckins(businessId: string): Promise<ServiceResult<CheckinRow[]>> {
  const { data, error } = await supabase
    .from('member_checkins')
    .select('id,member_id,checked_in_at,checked_out_at,members!inner(member_code,name,phone)')
    .eq('business_id', businessId)
    .order('checked_in_at', { ascending: false })
    .limit(500)
  if (error) return { data: null, error: safeError('load check-ins', error) }
  return {
    data: (data ?? []).map((r) => ({ ...r, member: r.members })) as unknown as CheckinRow[],
    error: null,
  }
}

export async function checkIn(businessId: string, memberId: string): Promise<ServiceResult<CheckinRow>> {
  const { data, error } = await supabase
    .from('member_checkins')
    .insert({ business_id: businessId, member_id: memberId })
    .select('id,member_id,checked_in_at,checked_out_at,members!inner(member_code,name,phone)')
    .single()
  if (error) return { data: null, error: error.message.includes('one_open') || error.message.includes('unique') ? 'This member is already checked in.' : safeError('check in member', error) }
  await logActivity(businessId, 'check_in', 'member', memberId, 'Member checked in')
  return { data: { ...data, member: data.members } as unknown as CheckinRow, error: null }
}

export async function checkOut(businessId: string, checkinId: string): Promise<ServiceResult<null>> {
  const { data, error } = await supabase
    .from('member_checkins')
    .update({ checked_out_at: new Date().toISOString() })
    .eq('business_id', businessId)
    .eq('id', checkinId)
    .is('checked_out_at', null)
    .select('member_id')
    .single()
  if (error) return { data: null, error: safeError('check out member', error) }
  await logActivity(businessId, 'check_out', 'member', data.member_id, 'Member checked out')
  return { data: null, error: null }
}

export async function listSeats(businessId: string): Promise<ServiceResult<SeatRow[]>> {
  const { data, error } = await supabase
    .from('seats')
    .select('id,seat_code,status,member_id,assigned_at,note,members(member_code,name)')
    .eq('business_id', businessId)
    .order('seat_code', { ascending: true })
    .limit(1000)
  if (error) return { data: null, error: safeError('load seats', error) }
  return { data: (data ?? []).map((r) => ({ ...r, member: r.members })) as unknown as SeatRow[], error: null }
}

export async function createSeat(businessId: string, seatCode: string): Promise<ServiceResult<SeatRow>> {
  const { data, error } = await supabase
    .from('seats')
    .insert({ business_id: businessId, seat_code: seatCode.trim().toUpperCase() })
    .select('id,seat_code,status,member_id,assigned_at,note,members(member_code,name)')
    .single()
  if (error) return { data: null, error: safeError('create seat', error) }
  await logActivity(businessId, 'create', 'seat', data.id, `Seat ${data.seat_code} created`)
  return { data: { ...data, member: data.members } as unknown as SeatRow, error: null }
}

export async function updateSeat(input: {
  businessId: string
  seatId: string
  status: SeatRow['status']
  memberId: string | null
  note?: string | null
}): Promise<ServiceResult<SeatRow>> {
  const assigned = input.memberId ? new Date().toISOString() : null
  const { data, error } = await supabase
    .from('seats')
    .update({ status: input.status, member_id: input.memberId, assigned_at: assigned, note: input.note?.trim() || null })
    .eq('business_id', input.businessId)
    .eq('id', input.seatId)
    .select('id,seat_code,status,member_id,assigned_at,note,members(member_code,name)')
    .single()
  if (error) return { data: null, error: safeError('update seat', error) }
  await logActivity(input.businessId, 'update', 'seat', input.seatId, `Seat ${data.seat_code} updated`)
  return { data: { ...data, member: data.members } as unknown as SeatRow, error: null }
}

export async function listActivity(businessId: string): Promise<ServiceResult<ActivityRow[]>> {
  const { data, error } = await supabase
    .from('activity_log')
    .select('id,action,entity_type,description,created_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(300)
  if (error) return { data: null, error: safeError('load activity', error) }
  return { data: (data ?? []) as ActivityRow[], error: null }
}

export async function logActivity(businessId: string, action: string, entityType: string, entityId: string | null, description: string) {
  const { error } = await supabase.rpc('log_activity', {
    p_business_id: businessId,
    p_action: action,
    p_entity_type: entityType,
    p_entity_id: entityId,
    p_description: description,
  })
  if (error) console.warn('[operations.service] activity log failed:', error)
}

export async function getOperationSummary(businessId: string): Promise<ServiceResult<OperationSummary>> {
  const today = new Date().toISOString().slice(0, 10)
  const [expenses, checkins, seats] = await Promise.all([
    supabase.from('expenses').select('amount,expense_date').eq('business_id', businessId).limit(1000),
    supabase.from('member_checkins').select('checked_in_at,checked_out_at').eq('business_id', businessId).gte('checked_in_at', `${today}T00:00:00`).limit(1000),
    supabase.from('seats').select('status').eq('business_id', businessId).limit(1000),
  ])
  if (expenses.error) return { data: null, error: safeError('load expense summary', expenses.error) }
  if (checkins.error) return { data: null, error: safeError('load check-in summary', checkins.error) }
  if (seats.error) return { data: null, error: safeError('load seat summary', seats.error) }
  const rows = expenses.data ?? []
  return {
    data: {
      expenses: rows.reduce((s, r) => s + Number(r.amount), 0),
      todayExpenses: rows.filter((r) => r.expense_date === today).reduce((s, r) => s + Number(r.amount), 0),
      todayCheckins: (checkins.data ?? []).length,
      openCheckins: (checkins.data ?? []).filter((r) => !r.checked_out_at).length,
      availableSeats: (seats.data ?? []).filter((r) => r.status === 'available').length,
      occupiedSeats: (seats.data ?? []).filter((r) => r.status === 'occupied').length,
      reservedSeats: (seats.data ?? []).filter((r) => r.status === 'reserved').length,
    },
    error: null,
  }
}

export interface OpsMember {
  id: string
  member_code: string
  name: string
  phone: string
  status: string
}

export async function listOpsMembers(businessId: string): Promise<ServiceResult<OpsMember[]>> {
  const { data, error } = await supabase
    .from('members')
    .select('id,member_code,name,phone,status')
    .eq('business_id', businessId)
    .eq('status', 'active')
    .order('name', { ascending: true })
    .limit(1000)
  if (error) return { data: null, error: safeError('load members', error) }
  return { data: (data ?? []) as OpsMember[], error: null }
}
