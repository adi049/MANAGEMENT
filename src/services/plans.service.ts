import { supabase } from '../lib/supabase'
import { RPC } from '../lib/constants'
import type { ActivePlan, Plan, ServiceResult } from '../types'

/**
 * Plans service — VERIFIED integration (2026-08-25):
 *  - plans table: RLS "Users can manage their business plans" (ALL), scoped
 *    by business_id IN get_my_business_ids().
 *  - Mutations go through the existing SECURITY DEFINER RPCs:
 *    create_plan(p_business_id, p_name, p_duration_months, p_price)
 *    update_plan(p_plan_id, p_name, p_duration_months, p_price)
 *    deactivate_plan(p_plan_id)
 *
 * Historical memberships keep their own plan_duration_months + fee_amount
 * snapshots, so editing a plan here can never rewrite history.
 */

function mapError(context: string, err: { message: string; code?: string }): string {
  console.error(`[plans.service] ${context} failed:`, err)
  const m = (err.message || '').toLowerCase()
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.'
  }
  if (m.includes('jwt') || m.includes('token') && m.includes('expired')) {
    return 'Your session has expired. Please log in again.'
  }
  if (m.includes('access denied') || m.includes('do not have access')) {
    return 'You do not have access to this workspace.'
  }
  if (m.includes('name is required')) return 'Plan name is required.'
  if (m.includes('duration must be greater')) return 'Duration must be greater than zero.'
  if (m.includes('price cannot be negative')) return 'Price cannot be negative.'
  if (m.includes('plan not found')) return 'Plan not found.'
  if (err.code === '42501' || m.includes('row-level security')) {
    return 'You are not allowed to perform this action.'
  }
  return 'Something went wrong. Please try again.'
}

/** All plans for the business (active first, then by duration). */
export async function listPlans(): Promise<ServiceResult<Plan[]>> {
  const { data, error } = await supabase
    .from('plans')
    .select('id,business_id,name,duration_months,price,is_active,created_at')
    .order('is_active', { ascending: false })
    .order('duration_months', { ascending: true })
    .order('price', { ascending: true })
    .returns<Plan[]>()

  if (error) return { data: null, error: mapError('list', error) }
  return {
    data: (data ?? []).map((p) => ({
      ...p,
      price: Number(p.price),
      duration_months: Number(p.duration_months),
    })),
    error: null,
  }
}

/** Active plans for pickers (existing RPC, business-scoped). */
export async function getActivePlans(): Promise<ServiceResult<ActivePlan[]>> {
  const { data, error } = await supabase.rpc(RPC.getActivePlans)

  if (error) return { data: null, error: mapError('active plans', error) }
  const plans = ((data ?? []) as ActivePlan[]).map((p) => ({
    ...p,
    price: Number(p.price),
    duration_months: Number(p.duration_months),
  }))
  return { data: plans, error: null }
}

/** Create via the existing secure RPC (validates ownership server-side). */
export async function createPlan(input: {
  businessId: string
  name: string
  durationMonths: number
  price: number
}): Promise<ServiceResult<string>> {
  const { data, error } = await supabase.rpc(RPC.createPlan, {
    p_business_id: input.businessId,
    p_name: input.name,
    p_duration_months: input.durationMonths,
    p_price: input.price,
  })
  if (error) return { data: null, error: mapError('create', error) }
  return { data: data as string, error: null }
}

/** Update name/duration/price via the existing secure RPC. */
export async function updatePlan(input: {
  planId: string
  name: string
  durationMonths: number
  price: number
}): Promise<string | null> {
  const { error } = await supabase.rpc(RPC.updatePlan, {
    p_plan_id: input.planId,
    p_name: input.name,
    p_duration_months: input.durationMonths,
    p_price: input.price,
  })
  if (error) return mapError('update', error)
  return null
}

/** Deactivate via the existing secure RPC (never deletes — history stays valid). */
export async function deactivatePlan(planId: string): Promise<string | null> {
  const { error } = await supabase.rpc(RPC.deactivatePlan, { p_plan_id: planId })
  if (error) return mapError('deactivate', error)
  return null
}

/**
 * Reactivate a plan.
 *
 * ⚠ BACKEND GAP: no `reactivate_plan` RPC exists in the inspected schema.
 * Reactivation is done through a direct RLS-scoped UPDATE — the existing
 * "Users can manage their business plans" ALL policy already authorizes it
 * for the owning business. Reported for a future dedicated RPC.
 */
export async function reactivatePlan(planId: string): Promise<string | null> {
  const { error } = await supabase.from('plans').update({ is_active: true }).eq('id', planId)
  if (error) return mapError('reactivate', error)
  return null
}
