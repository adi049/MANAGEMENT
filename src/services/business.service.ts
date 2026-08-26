import { supabase } from '../lib/supabase'
import { BUSINESSES_TABLE, RPC } from '../lib/constants'
import type { Business, BusinessType, CreateBusinessInput, ServiceResult } from '../types'

/**
 * Business service — VERIFIED integration (2026-08-25):
 *  - public.businesses: RLS allows authenticated SELECT scoped via
 *    get_my_business_ids() (ownership lives in public.business_users).
 *  - create_business(p_name, p_type, p_phone, p_email, p_address):
 *    SECURITY DEFINER, assigns auth.uid() as owner, returns the businesses row.
 */

function describeError(context: string, err: { message: string; code?: string }): string {
  // Useful technical detail goes to the console only; users get safe copy.
  console.error(`[business.service] ${context} failed:`, err)
  const m = err.message.toLowerCase()
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.'
  }
  if (err.code === '42501' || m.includes('row-level security')) {
    return 'You are not allowed to perform this action.'
  }
  if (m.includes('only the business owner')) return 'Only the business owner can change business settings.'
  if (m.includes('retention')) return 'Retention period must be between 1 and 3650 days.'
  return context === 'create'
    ? 'Unable to create your business right now. Please try again.'
    : context === 'update'
      ? 'Unable to update your business right now. Please try again.'
      : 'Unable to load your business. Please try again.'
}

/**
 * Loads the business linked to the current user through business_users.
 * RLS restricts the rows to that user's business; limit(1) keeps maybeSingle
 * safe even if a user is ever attached to more than one business.
 */
export async function getMyBusiness(): Promise<ServiceResult<Business | null>> {
  const { data, error } = await supabase
    .from(BUSINESSES_TABLE)
    .select('id,name,business_type,phone,email,address,created_at,retention_days')
    .limit(1)
    .maybeSingle()

  if (error) return { data: null, error: describeError('load', error) }
  return { data: (data as Business | null) ?? null, error: null }
}

/**
 * Creates the owner's business via the existing secure RPC.
 * The function (not the client) assigns ownership from auth.uid().
 */
export interface UpdateBusinessInput {
  businessId: string
  name: string
  type: BusinessType
  phone: string
  email: string
  address: string
  retentionDays: number
}

export async function updateBusinessSettings(input: UpdateBusinessInput): Promise<ServiceResult<Business>> {
  const { data, error } = await supabase.rpc(RPC.updateBusinessSettings, {
    p_business_id: input.businessId,
    p_name: input.name,
    p_type: input.type,
    p_phone: input.phone || null,
    p_email: input.email || null,
    p_address: input.address || null,
    p_retention_days: input.retentionDays,
  })
  if (error) return { data: null, error: describeError('update', error) }
  const row = (Array.isArray(data) ? data[0] : data) as Business | null
  return row ? { data: row, error: null } : { data: null, error: 'Business settings were saved but could not be loaded. Please refresh.' }
}

export async function createBusiness(input: CreateBusinessInput): Promise<ServiceResult<Business>> {
  const { data, error } = await supabase.rpc(RPC.createBusiness, {
    p_name: input.name,
    p_type: input.type,
    p_phone: input.phone || null,
    p_email: input.email || null,
    p_address: input.address || null,
  })

  if (error) return { data: null, error: describeError('create', error) }
  const row = (Array.isArray(data) ? data[0] : data) as Business | null
  if (!row) return { data: null, error: 'Business was created but could not be loaded. Please refresh.' }
  return { data: row, error: null }
}
