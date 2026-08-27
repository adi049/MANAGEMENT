import type { BusinessType, PaymentMethod, PaymentStatus, PaymentType } from '../types'

export const APP_NAME = 'LUNA MANAGEMENT'

/**
 * Business type options shown during business setup.
 * DB column businesses.business_type is unconstrained text (default 'other') —
 * these are the app's canonical values.
 */
export const BUSINESS_TYPES: ReadonlyArray<{ value: BusinessType; label: string }> = [
  { value: 'library', label: 'Library' },
  { value: 'gym', label: 'Gym' },
  { value: 'coaching', label: 'Coaching Institute' },
  { value: 'training_center', label: 'Training Center' },
  { value: 'club', label: 'Club' },
  { value: 'academy', label: 'Academy' },
  { value: 'coworking', label: 'Coworking Space' },
  { value: 'other', label: 'Other' },
]

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = Object.fromEntries(
  BUSINESS_TYPES.map((t) => [t.value, t.label]),
) as Record<BusinessType, string>

// ── Payment option lists (mirror DB CHECK constraints exactly) ──────────────

export const PAYMENT_METHODS: ReadonlyArray<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = Object.fromEntries(
  PAYMENT_METHODS.map((m) => [m.value, m.label]),
) as Record<PaymentMethod, string>

export const PAYMENT_TYPES: ReadonlyArray<{ value: PaymentType; label: string }> = [
  { value: 'online', label: 'Online / System Payment' },
  { value: 'external', label: 'External Payment' },
]

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  online: 'Online',
  external: 'External',
}

export const PAYMENT_STATUSES: ReadonlyArray<{ value: PaymentStatus; label: string }> = [
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'pending', label: 'Pending' },
]

// ── Member directory ────────────────────────────────────────────────────────

/** Matches the window used by the backend get_expiring_members(p_days) default. */
export const EXPIRING_SOON_DAYS = 7
export const MEMBERS_PAGE_SIZE = 25
/** Chunk width when streaming pages server-side (kept ≤ PostgREST row limits). */
export const MEMBERS_FETCH_CHUNK = 100

// ── Member photos (existing private bucket, verified via storage policies) ──

export const MEMBER_PHOTOS_BUCKET = 'member-photos'
/** Raw file guard before client-side compression. */
export const PHOTO_MAX_RAW_BYTES = 8 * 1024 * 1024
/** Longest edge after client-side resize. */
export const PHOTO_MAX_DIMENSION = 1024
export const PHOTO_JPEG_QUALITY = 0.85
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
/** Signed URL lifetime (seconds) and in-memory cache TTL (ms, slightly shorter). */
export const PHOTO_SIGNED_URL_TTL_S = 3600
export const PHOTO_URL_CACHE_TTL_MS = 55 * 60 * 1000

/**
 * Money formatting — single-currency MVP.
 * TODO(phase 5+): move to a per-business currency setting.
 */
export const CURRENCY_CODE = 'INR'

// ── Database integration points (VERIFIED against the live schema) ──────────

export const BUSINESSES_TABLE = 'businesses'

export const RPC = {
  // business
  createBusiness: 'create_business',
  updateBusinessSettings: 'update_business_settings',
  // plans
  getActivePlans: 'get_active_plans',
  createPlan: 'create_plan',
  updatePlan: 'update_plan',
  deactivatePlan: 'deactivate_plan',
  // members
  createMember: 'create_member',
  updateMember: 'update_member',
  deactivateMember: 'deactivate_member',
  searchMembers: 'search_members',
  getMemberProfile: 'get_member_profile',
  // memberships
  createMembership: 'create_membership',
  renewMembership: 'renew_membership',
  getCurrentMembership: 'get_current_membership',
  calcMembershipEndDate: 'calculate_membership_end_date',
  // payments
  createPayment: 'create_payment',
  createExternalPayment: 'create_external_payment',
  // dashboard
  getDashboardStats: 'get_dashboard_stats',
  getExpiringMembers: 'get_expiring_members',
  // notifications (existing backend stream — consumed, never generated client-side)
  getMyNotifications: 'get_my_notifications',
  getUnreadNotificationCount: 'get_unread_notification_count',
  markNotificationRead: 'mark_notification_read',
  // retention / archive (Phase 5 migration — gated on owner approval)
  reactivateMember: 'reactivate_member',
  archiveMember: 'archive_member',
  restoreMember: 'restore_member',
  deleteMemberPermanently: 'delete_member_permanently',
  getArchiveCandidates: 'get_archive_candidates',
} as const

// ── Retention / archive (Phase 5) ───────────────────────────────────────────

/**
 * Fallback retention window when the business row hasn't delivered
 * retention_days yet (pre-migration rows can't exist in the UI by design;
 * this only guards display math). Server value is authoritative.
 */
export const RETENTION_DAYS_DEFAULT = 90
/** Safety cap for the archive lanes' list queries. */
export const ARCHIVE_LIST_LIMIT = 500

// ── Notifications ───────────────────────────────────────────────────────────

/** Client-side page width for the notifications list (getter returns business-scoped rows). */
export const NOTIFICATIONS_PAGE_SIZE = 25
/** How many recent items the header bell dropdown shows. */
export const NOTIFICATIONS_BELL_PREVIEW = 6
/** Concurrency width when composing "mark all read" from the single-row RPC. */
export const NOTIFICATIONS_MARK_READ_BATCH = 8
