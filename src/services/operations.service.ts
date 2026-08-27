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
  const { data, error } = await supabase
    .from('expenses')
    .select('amount,expense_date')
    .eq('business_id', businessId)
    .limit(1000)

  if (error) return { data: null, error: safeError('load expense summary', error) }

  const rows = data ?? []
  return {
    data: {
      expenses: rows.reduce((sum, row) => sum + Number(row.amount), 0),
      todayExpenses: rows
        .filter((row) => row.expense_date === today)
        .reduce((sum, row) => sum + Number(row.amount), 0),
      todayCheckins: 0,
      openCheckins: 0,
      availableSeats: 0,
      occupiedSeats: 0,
      reservedSeats: 0,
    },
    error: null,
  }
}
