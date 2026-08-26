import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  CreditCard,
  Hourglass,
  Layers,
  Plus,
  RefreshCcw,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Card, EmptyState } from '../../components/ui/Card'
import { Skeleton } from '../../components/ui/Skeleton'
import { MemberAvatar } from '../../components/members/MemberAvatar'
import { NotificationRow } from '../../components/notifications/NotificationRow'
import { cn } from '../../lib/utils'
import { BUSINESS_TYPE_LABELS } from '../../lib/constants'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../context/NotificationsContext'
import * as membersService from '../../services/members.service'
import {
  getDashboardStats,
  getExpiringMembers,
  type DashboardStats,
  type ExpiringMember,
} from '../../services/dashboard.service'
import {
  listNotifications,
  markNotificationRead,
  type AppNotification,
} from '../../services/notifications.service'
import { formatMoney } from '../../lib/memberStatus'
import { formatDate, membershipCountdown } from '../../lib/dates'

/** Attention rows displayed (and plan-enriched) — remainder lives on /members. */
const ATTENTION_SHOWN = 6
/** Latest alerts shown from the existing notification stream. */
const ALERTS_SHOWN = 5

type Accent = 'emerald' | 'amber' | 'rose' | 'gold' | 'orange' | 'neutral'

const ACCENTS: Record<Accent, { icon: string; well: string }> = {
  emerald: { icon: 'text-brand-300', well: 'border-brand-500/20 bg-brand-500/[0.08]' },
  amber: { icon: 'text-amber-200/90', well: 'border-amber-400/15 bg-amber-400/[0.07]' },
  rose: { icon: 'text-rose-300/90', well: 'border-rose-500/15 bg-rose-500/[0.07]' },
  gold: { icon: 'text-gold-300', well: 'border-gold-400/20 bg-gold-400/[0.08]' },
  orange: { icon: 'text-orange-200/90', well: 'border-orange-400/15 bg-orange-400/[0.06]' },
  neutral: { icon: 'text-zinc-400', well: 'border-white/[0.06] bg-white/[0.03]' },
}

function StatCard({
  label,
  icon: Icon,
  accent,
  caption,
  value,
  loading,
}: {
  label: string
  icon: LucideIcon
  accent: Accent
  caption: string
  value: string | null
  loading: boolean
}) {
  const a = ACCENTS[accent]
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">{label}</p>
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg border', a.well)}>
          <Icon className={cn('h-4 w-4', a.icon)} aria-hidden />
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-16" />
      ) : (
        <p className="mt-3 text-2xl font-semibold tracking-tight text-zinc-50">{value ?? '—'}</p>
      )}
      <p className="mt-1 truncate text-[11px] text-zinc-600">{caption}</p>
    </Card>
  )
}

function greeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function DashboardPage() {
  const { business } = useAuth()
  const navigate = useNavigate()
  const businessType = business ? BUSINESS_TYPE_LABELS[business.business_type].toLowerCase() : 'business'
  const today = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())

  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [expiring, setExpiring] = useState<ExpiringMember[] | null>(null)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [alerts, setAlerts] = useState<AppNotification[] | null>(null)
  const [alertsError, setAlertsError] = useState<string | null>(null)
  const [planNames, setPlanNames] = useState<Readonly<Record<string, string>>>({})
  const [busyAlertIds, setBusyAlertIds] = useState<ReadonlySet<string>>(new Set())
  const { unreadCount, refreshUnread } = useNotifications()

  /**
   * Plan names aren't part of get_expiring_members' row shape — enrich ONLY the
   * few displayed rows via the existing get_current_membership getter (bounded,
   * ≤ ATTENTION_SHOWN calls, fired after the list renders so it never blocks).
   */
  const enrichPlanNames = useCallback(async (rows: ExpiringMember[]) => {
    setPlanNames({})
    const results = await Promise.all(
      rows.map((m) => membersService.getCurrentMembership(m.member_id).catch(() => null)),
    )
    const map: Record<string, string> = {}
    results.forEach((row, i) => {
      const name = row?.plan_name
      if (name) map[rows[i].member_id] = name
    })
    setPlanNames(map)
  }, [])

  // No state dependencies: reading statsError here recreated the callback on
  // every error, which re-fired the mount effect and caused reload loops.
  const load = useCallback(async () => {
    setRefreshing(true)
    const [statsResult, expiringResult, alertsResult] = await Promise.all([
      getDashboardStats(),
      getExpiringMembers(7),
      listNotifications(false),
    ])

    let nextError: string | null = null
    if (statsResult.error || !statsResult.data) {
      nextError = statsResult.error ?? 'Unable to load statistics.'
      setStats(null)
    } else {
      setStats(statsResult.data)
    }
    if (expiringResult.error || !expiringResult.data) {
      if (nextError === null) nextError = expiringResult.error ?? null
      setExpiring([])
    } else {
      setExpiring(expiringResult.data)
      void enrichPlanNames(expiringResult.data.slice(0, ATTENTION_SHOWN))
    }
    if (alertsResult.error || !alertsResult.data) {
      setAlertsError(alertsResult.error ?? 'Unable to load alerts right now.')
      setAlerts(null)
    } else {
      setAlertsError(null)
      setAlerts(alertsResult.data.slice(0, ALERTS_SHOWN))
    }
    setStatsError(nextError)
    setRefreshing(false)
  }, [enrichPlanNames])

  useEffect(() => {
    void load()
  }, [load])

  /** Alert interactions — optimistic read state, badge re-synced via shared context. */
  async function markAlertRead(n: AppNotification) {
    if (n.is_read || busyAlertIds.has(n.notification_id)) return
    setBusyAlertIds((prev) => new Set(prev).add(n.notification_id))
    setAlerts((prev) =>
      prev ? prev.map((r) => (r.notification_id === n.notification_id ? { ...r, is_read: true } : r)) : prev,
    )
    const result = await markNotificationRead(n.notification_id)
    setBusyAlertIds((prev) => {
      const next = new Set(prev)
      next.delete(n.notification_id)
      return next
    })
    if (result.error) {
      setAlerts((prev) =>
        prev
          ? prev.map((r) => (r.notification_id === n.notification_id ? { ...r, is_read: false } : r))
          : prev,
      )
    }
    void refreshUnread()
  }

  function openAlert(n: AppNotification) {
    if (!n.is_read) void markAlertRead(n)
    navigate(n.member_id ? `/members/${n.member_id}` : '/notifications')
  }

  const statCards: Array<{
    label: string
    icon: LucideIcon
    accent: Accent
    caption: string
    value: string | null
  }> = [
    { label: 'Total Members', icon: Users, accent: 'neutral', caption: 'Every member on record', value: stats ? String(stats.total_members) : null },
    { label: 'Active', icon: UserCheck, accent: 'emerald', caption: 'Currently valid memberships', value: stats ? String(stats.active_members) : null },
    { label: 'Expiring Soon', icon: Clock3, accent: 'amber', caption: 'Memberships ending tomorrow', value: stats ? String(stats.expiring_tomorrow) : null },
    { label: 'Expired', icon: AlertTriangle, accent: 'rose', caption: 'Past their end date', value: stats ? String(stats.expired_members) : null },
    { label: "Today's Collection", icon: Wallet, accent: 'gold', caption: 'Payments received today', value: stats ? formatMoney(stats.today_collection) : null },
    { label: 'Pending Amount', icon: Hourglass, accent: 'orange', caption: 'Dues on active memberships', value: stats ? formatMoney(stats.pending_amount) : null },
  ]

  return (
    <div className="space-y-6">
      {/* Welcome hero */}
      <section className="luna-hero relative overflow-hidden rounded-2xl border border-white/[0.06] p-6 sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-8 bottom-0 h-64 w-64 rounded-full bg-white/[0.035] blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-500">{today}</p>
            <h2 className="mt-2 max-w-xl text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
              {greeting()}
              {business?.name ? ` — ${business.name}` : ''}
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-400">
              Your business, organized under one calm view. Here's what needs your attention across your {businessType} today.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={refreshing}
            aria-label="Refresh dashboard"
            className="rounded-lg border border-white/[0.08] bg-ink-800/60 p-2.5 text-zinc-500 transition-colors duration-150 hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-50"
          >
            <RefreshCcw className={cn('h-4 w-4', refreshing && 'animate-spin')} aria-hidden />
          </button>
        </div>
      </section>

      {statsError && (
        <Card className="flex items-start justify-between gap-4 p-5" role="alert">
          <p className="text-sm text-rose-300">{statsError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="shrink-0 text-[13px] font-medium text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
          >
            Retry
          </button>
        </Card>
      )}

      {/* Statistics (existing get_dashboard_stats RPC) */}
      <section aria-label="Key statistics">
        <h3 className="mb-3 text-sm font-semibold text-zinc-200">Overview</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {statCards.map((s) => (
            <StatCard key={s.label} {...s} loading={stats === null && statsError === null} />
          ))}
        </div>
      </section>

      {/* Attention (existing get_expiring_members) + latest alerts (existing notification stream) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label="Attention required">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <h3 className="text-sm font-semibold text-zinc-200">Attention required</h3>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                {expiring === null ? '…' : expiring.length} expiring this week
              </span>
            </div>

            {expiring === null ? (
              <div className="space-y-3 p-5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : expiring.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-brand-500/20 bg-brand-500/[0.08]">
                  <ShieldCheck className="h-5 w-5 text-brand-300" aria-hidden />
                </div>
                <h4 className="mt-4 text-sm font-semibold text-zinc-200">No memberships are expiring soon.</h4>
                <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-zinc-500">
                  Nothing ends within the next 7 days. Expiry, renewal and pending payment alerts
                  will surface here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {expiring.slice(0, ATTENTION_SHOWN).map((m) => (
                  <li
                    key={m.member_id}
                    className="flex items-center transition-colors duration-150 hover:bg-white/[0.025]"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/members/${m.member_id}`)}
                      aria-label={`View member ${m.name}`}
                      className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-5 focus:outline-none focus-visible:bg-white/[0.04]"
                    >
                      <MemberAvatar path={m.photo_url} name={m.name} size="sm" />
                      <div className="min-w-0 flex-1 text-left">
                        <p className="truncate text-sm font-medium text-zinc-100">{m.name}</p>
                        <p className="truncate text-[11px] text-zinc-600">
                          <span className="font-mono">{m.member_code}</span>
                          {planNames[m.member_id] ? ` · ${planNames[m.member_id]}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p
                          className={cn(
                            'text-[12.5px] font-medium',
                            m.days_remaining <= 1
                              ? 'font-semibold text-amber-100'
                              : 'text-amber-200/90',
                          )}
                        >
                          {membershipCountdown(m.days_remaining)}
                        </p>
                        <p className="text-[11px] text-zinc-600">Ends {formatDate(m.end_date)}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label={`Renew membership for ${m.name}`}
                      title="Renew membership"
                      onClick={() => navigate(`/members/${m.member_id}?renew=1`)}
                      className="mr-3 rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-brand-500/[0.12] hover:text-brand-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                    >
                      <RefreshCcw className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        {/* Latest alerts — the same stream as /notifications, in compact form */}
        <section aria-label="Latest alerts">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
              <h3 className="text-sm font-semibold text-zinc-200">Latest alerts</h3>
              {unreadCount !== null && unreadCount > 0 && (
                <span className="rounded-full border border-brand-500/25 bg-brand-500/[0.1] px-2 py-0.5 text-[11px] font-medium text-brand-300">
                  {unreadCount} unread
                </span>
              )}
            </div>

            {alertsError ? (
              <div className="flex items-center justify-between gap-3 px-5 py-6">
                <p className="text-[13px] text-rose-300">{alertsError}</p>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="shrink-0 rounded text-[12.5px] font-medium text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                >
                  Retry
                </button>
              </div>
            ) : alerts === null ? (
              <ul className="divide-y divide-white/[0.05]">
                {Array.from({ length: 3 }).map((_, i) => (
                  <li key={i} className="flex items-center gap-3 px-4 py-3">
                    <Skeleton className="h-8 w-8 rounded-lg" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3 w-1/2" />
                      <Skeleton className="h-2.5 w-4/5" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : alerts.length === 0 ? (
              <EmptyState
                compact
                icon={ShieldCheck}
                title="You're all caught up."
                description="No alerts yet — expiry and payment reminders will surface here."
              />
            ) : (
              <>
                <ul className="divide-y divide-white/[0.05]">
                  {alerts.map((n) => (
                    <NotificationRow
                      key={n.notification_id}
                      notification={n}
                      dense
                      busy={busyAlertIds.has(n.notification_id)}
                      onOpen={openAlert}
                      onMarkRead={(row) => void markAlertRead(row)}
                    />
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => navigate('/notifications')}
                  className="flex w-full items-center justify-center gap-1.5 border-t border-white/[0.06] px-4 py-2.5 text-[12.5px] font-medium text-brand-300 transition-colors hover:bg-white/[0.03] hover:text-brand-200 focus:outline-none focus-visible:bg-white/[0.05]"
                >
                  View all notifications
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </button>
              </>
            )}
          </Card>
        </section>
      </div>

      {/* Quick actions + getting started */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-zinc-200">Quick actions</h3>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { to: '/members/new', icon: Plus, label: 'Add member' },
              { to: '/plans', icon: Layers, label: 'Manage plans' },
              { to: '/payments', icon: CreditCard, label: 'View payments' },
              { to: '/operations', icon: Wallet, label: 'Daily operations' },
            ].map(({ to, icon: Icon, label }) => (
              <Link
                key={label}
                to={to}
                className="group rounded-xl border border-white/[0.06] bg-ink-800/50 p-4 transition-colors duration-150 hover:border-brand-500/25 hover:bg-ink-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                <Icon className="h-[18px] w-[18px] text-zinc-500 transition-colors group-hover:text-brand-300" aria-hidden />
                <p className="mt-2.5 text-[13px] font-semibold text-zinc-200">{label}</p>
                <ArrowRight className="mt-1 h-3.5 w-3.5 text-zinc-600 transition-all group-hover:translate-x-0.5 group-hover:text-brand-400" aria-hidden />
              </Link>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-zinc-200">Getting started</h3>
          <ul className="mt-4 space-y-1">
            <li className="flex items-center gap-3 rounded-lg px-2 py-2.5">
              <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-brand-400" aria-hidden />
              <span className="text-[13px] text-zinc-500 line-through">Create your business profile</span>
            </li>
            {[
              { to: '/plans', label: 'Set up your membership plans', done: false },
              { to: '/members/new', label: 'Add your first member', done: stats ? stats.total_members > 0 : false },
              { to: '/payments', label: 'View your payments', done: stats ? stats.today_collection > 0 : false },
            ].map(({ to, label, done }) => (
              <li key={label}>
                <Link
                  to={to}
                  className="flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors duration-150 hover:bg-white/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                >
                  {done ? (
                    <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-brand-400" aria-hidden />
                  ) : (
                    <Circle className="h-[18px] w-[18px] shrink-0 text-zinc-600" aria-hidden />
                  )}
                  <span className={cn('text-[13px]', done ? 'text-zinc-500 line-through' : 'text-zinc-300')}>
                    {label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
