import { supabase } from '../lib/supabase'
import type { ServiceResult } from '../types'

export interface ReportMember {
  id: string
  member_code: string
  name: string
  phone: string
  status: string
  created_at: string
}

export interface ReportMembership {
  id: string
  member_id: string
  start_date: string
  end_date: string
  fee_amount: number
  status: string
  plan: { name: string } | null
}

export interface ReportExpense {
  id: string
  title: string
  category: string
  amount: number
  expense_date: string
  payment_method: string
  note: string | null
}

export interface ReportPayment {
  id: string
  member_id: string
  membership_id: string | null
  amount: number
  payment_date: string
  payment_method: string
  payment_type: string
  payment_status: string
  notes: string | null
}

const PAGE = 500

async function allRows<T>(table: string, select: string): Promise<ServiceResult<T[]>> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(select).range(from, from + PAGE - 1)
    if (error) return { data: null, error: error.message }
    const batch = (data ?? []) as T[]
    rows.push(...batch)
    if (batch.length < PAGE) break
  }
  return { data: rows, error: null }
}

export async function getReportData(filters: {
  from?: string
  to?: string
}): Promise<ServiceResult<{ members: ReportMember[]; memberships: ReportMembership[]; payments: ReportPayment[]; expenses: ReportExpense[] }>> {
  const [membersResult, membershipsResult, paymentsResult, expensesResult] = await Promise.all([
    allRows<ReportMember>('members', 'id,member_code,name,phone,status,created_at'),
    allRows<ReportMembership>('memberships', 'id,member_id,start_date,end_date,fee_amount,status,plans(name)'),
    allRows<ReportPayment>('payments', 'id,member_id,membership_id,amount,payment_date,payment_method,payment_type,payment_status,notes'),
    allRows<ReportExpense>('expenses', 'id,title,category,amount,expense_date,payment_method,note'),
  ])

  if (membersResult.error) return { data: null, error: membersResult.error }
  if (membershipsResult.error) return { data: null, error: membershipsResult.error }
  if (paymentsResult.error) return { data: null, error: paymentsResult.error }
  if (expensesResult.error) return { data: null, error: expensesResult.error }

  let payments = paymentsResult.data ?? []
  if (filters.from) payments = payments.filter((p) => p.payment_date >= `${filters.from}T00:00:00`)
  if (filters.to) payments = payments.filter((p) => p.payment_date <= `${filters.to}T23:59:59.999`)

  return {
    data: {
      members: membersResult.data ?? [],
      memberships: (membershipsResult.data ?? []).map((m) => ({
        ...m,
        fee_amount: Number(m.fee_amount),
        plan: m.plan as { name: string } | null,
      })),
      payments: payments.map((p) => ({ ...p, amount: Number(p.amount) })),
      expenses: (expensesResult.data ?? []).map((e) => ({ ...e, amount: Number(e.amount) })),
    },
    error: null,
  }
}
