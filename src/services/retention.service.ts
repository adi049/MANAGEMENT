import { supabase } from '../lib/supabase'
import { RPC, ARCHIVE_LIST_LIMIT } from '../lib/constants'
import type { Member, ServiceResult } from '../types'

/**
 * Retention / archive service (Phase 5).
 *
 * Reads: RLS-scoped PostgREST on members (business-scoped lanes).
 * Writes: EXCLUSIVELY the Phase 5 SECURITY DEFINER RPCs
 * (reactivate/archive/restore/delete_member_permanently). The RPCs re-verify
 * status, retention and ownership server-side — even a manipulated client
 * cannot archive/delete an active or another business's member.
 * Permanent delete path: RPC deletes the row (children CASCADE), then the
 * client best-effort removes the returned photo object.
 */

function mapError(context: string, err: { message: string; code?: string }): string {
  console.error(`[retention.service] ${context} failed:`, err)
  const m = (err.message || '').toLowerCase()
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'Unable to reach the server. Check your connection and try again.'
  }
  if (m.includes('jwt')) return 'Your session has expired. Please log in again.'
  if (m.includes('only the business owner')) {
    return 'Only the business owner can permanently delete members.'
  }
  if (m.includes('not eligible for permanent deletion')) {
    return 'Only archived members past their retention period can be permanently deleted.'
  }
  if (m.includes('not eligible for archive')) {
    return 'This member is not eligible for archive yet — the retention period must have passed.'
  }
  if (m.includes('not inactive')) return 'This member is not inactive.'
  if (err.code === '42501' || m.includes('row-level security') || m.includes('access denied')) {
    return 'You are not allowed to perform this action.'
  }
  if (m.includes('not found')) return 'Member not found.'
  return 'Something went wrong. Please try again.'
}

/** Current user's role within a business (business_users SELECT: own rows only). */
export type BusinessRole = 'owner' | 'staff'

export async function getMyBusinessRole(
  businessId: string,
  userId: string,
): Promise<BusinessRole | null> {
  const { data, error } = await supabase
    .from('business_users')
    .select('role')
    .eq('business_id', businessId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) {
    console.error('[retention.service] role lookup failed:', error)
    return null
  }
  return (data?.role as BusinessRole | undefined) ?? null
}

// ── Lane reads ──────────────────────────────────────────────────────────────

const LANE_SELECT =
  'id,business_id,member_code,name,phone,photo_url,status,deactivated_at,archived_at,created_at,updated_at' as const

export type LaneMember = Pick<
  Member,
  | 'id'
  | 'business_id'
  | 'member_code'
  | 'name'
  | 'phone'
  | 'photo_url'
  | 'status'
  | 'deactivated_at'
  | 'archived_at'
  | 'created_at'
  | 'updated_at'
>

/** Inactive, NOT archived members (the review lane), oldest deactivation first. */
export async function listInactiveMembers(): Promise<ServiceResult<LaneMember[]>> {
  const { data, error } = await supabase
    .from('members')
    .select(LANE_SELECT)
    .eq('status', 'inactive')
    .is('archived_at', null)
    .order('deactivated_at', { ascending: true, nullsFirst: false })
    .limit(ARCHIVE_LIST_LIMIT)
  if (error) return { data: null, error: mapError('inactive lane', error) }
  return { data: (data ?? []) as LaneMember[], error: null }
}

/** Archived members (recoverable until explicitly deleted), newest archive first. */
export async function listArchivedMembers(): Promise<ServiceResult<LaneMember[]>> {
  const { data, error } = await supabase
    .from('members')
    .select(LANE_SELECT)
    .eq('status', 'inactive')
    .not('archived_at', 'is', null)
    .order('archived_at', { ascending: false })
    .limit(ARCHIVE_LIST_LIMIT)
  if (error) return { data: null, error: mapError('archived lane', error) }
  return { data: (data ?? []) as LaneMember[], error: null }
}

/** get_archive_candidates() — server-computed eligibility (existing Phase 5 RPC). */
export interface ArchiveCandidate {
  member_id: string
  member_code: string
  name: string
  phone: string
  photo_url: string | null
  deactivated_at: string | null
  archived_at: string | null
  days_inactive: number
  retention_days: number
  eligible_for_deletion: boolean
}

export async function getArchiveCandidates(): Promise<ServiceResult<ArchiveCandidate[]>> {
  const { data, error } = await supabase.rpc(RPC.getArchiveCandidates)
  if (error) return { data: null, error: mapError('candidates', error) }
  return {
    data: ((data ?? []) as ArchiveCandidate[]).map((c) => ({
      ...c,
      days_inactive: Number(c.days_inactive),
      retention_days: Number(c.retention_days),
    })),
    error: null,
  }
}

/** Lean lifecycle read for the member profile (RLS-scoped row SELECT). */
export interface MemberLifecycle {
  deactivated_at: string | null
  archived_at: string | null
}

export async function getMemberLifecycle(
  memberId: string,
): Promise<ServiceResult<MemberLifecycle | null>> {
  const { data, error } = await supabase
    .from('members')
    .select('deactivated_at,archived_at')
    .eq('id', memberId)
    .maybeSingle()
  if (error) return { data: null, error: mapError('lifecycle', error) }
  return { data: (data as MemberLifecycle | null) ?? null, error: null }
}

// ── Mutations (Phase 5 SECURITY DEFINER RPCs) ───────────────────────────────

export async function reactivateMember(memberId: string): Promise<string | null> {
  const { error } = await supabase.rpc(RPC.reactivateMember, { p_member_id: memberId })
  if (error) return mapError('reactivate', error)
  return null
}

export async function archiveMember(memberId: string): Promise<string | null> {
  const { error } = await supabase.rpc(RPC.archiveMember, { p_member_id: memberId })
  if (error) return mapError('archive', error)
  return null
}

export async function restoreMember(memberId: string): Promise<string | null> {
  const { error } = await supabase.rpc(RPC.restoreMember, { p_member_id: memberId })
  if (error) return mapError('restore', error)
  return null
}

export interface PermanentDeleteResult {
  success: boolean
  photo_path: string | null
}

export async function deleteMemberPermanently(
  memberId: string,
): Promise<ServiceResult<PermanentDeleteResult>> {
  const { data, error } = await supabase.rpc(RPC.deleteMemberPermanently, {
    p_member_id: memberId,
  })
  if (error) return { data: null, error: mapError('permanent delete', error) }
  const raw = data as { success?: unknown; photo_path?: unknown }
  return {
    data: {
      success: raw?.success === true,
      photo_path: typeof raw?.photo_path === 'string' && raw.photo_path.length > 0 ? raw.photo_path : null,
    },
    error: null,
  }
}
