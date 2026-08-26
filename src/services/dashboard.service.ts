import { supabase } from '../lib/supabase'
import { RPC } from '../lib/constants'
import type { ServiceResult } from '../types'

/**
 * Dashboard service — uses the EXISTING statistics RPCs only.
 * No duplicate statistics logic lives in the frontend.
 */

export interface DashboardStats {
  total_members: number
  active_members: number
  /** Members whose membership ends tomorrow (backend's exact definition). */
  expiring_tomorrow: number
  expired_members: number
  today_collection: number
  pending_amount: number
}

export interface ExpiringMember {
  member_id: string
  member_code: string
  name: string
  phone: string
  photo_url: string | null
  start_date: string
  end_date: string
  fee_amount: number
  days_remaining: number
}

function mapError(context: string, err: { message: string }): string {
  console.error(`[dashboard.service] ${context} failed:`, err)
  const m = (err.message || '').toLowerCase()
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.'
  }
  if (m.includes('jwt')) return 'Your session has expired. Please log in again.'
  return 'Unable to load your dashboard right now.'
}

export async function getDashboardStats(): Promise<ServiceResult<DashboardStats>> {
  const { data, error } = await supabase.rpc(RPC.getDashboardStats)
  if (error) return { data: null, error: mapError('stats', error) }
  const raw = data as Record<string, unknown>
  return {
    data: {
      total_members: Number(raw.total_members ?? 0),
      active_members: Number(raw.active_members ?? 0),
      expiring_tomorrow: Number(raw.expiring_tomorrow ?? 0),
      expired_members: Number(raw.expired_members ?? 0),
      today_collection: Number(raw.today_collection ?? 0),
      pending_amount: Number(raw.pending_amount ?? 0),
    },
    error: null,
  }
}

/** Members whose active membership ends within `days` (default 7, matching the backend default). */
export async function getExpiringMembers(days = 7): Promise<ServiceResult<ExpiringMember[]>> {
  const { data, error } = await supabase.rpc(RPC.getExpiringMembers, { p_days: days })
  if (error) return { data: null, error: mapError('expiring members', error) }
  return {
    data: ((data ?? []) as ExpiringMember[]).map((m) => ({
      ...m,
      fee_amount: Number(m.fee_amount),
      days_remaining: Number(m.days_remaining),
    })),
    error: null,
  }
}
