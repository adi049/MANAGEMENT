import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CreditCard,
  Eye,
  EyeOff,
  Pencil,
  Phone,
  RefreshCcw,
  Trash2,
  UserRoundCheck,
  UserRoundX,
  Wallet,
} from 'lucide-react'
import { Card, EmptyState, Badge } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { ProfileSkeleton } from '../../components/ui/Skeleton'
import { MemberAvatar } from '../../components/members/MemberAvatar'
import {
  MemberStatusChip,
  MembershipStatusChip,
  PaymentStateChip,
  PaymentStatusChip,
} from '../../components/members/chips'
import { RenewModal } from '../../components/members/RenewModal'
import { AddPaymentModal } from '../../components/members/AddPaymentModal'
import { PermanentDeleteModal } from '../../components/members/PermanentDeleteModal'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useNotifications } from '../../context/NotificationsContext'
import * as membersService from '../../services/members.service'
import * as notificationsService from '../../services/notifications.service'
import * as retentionService from '../../services/retention.service'
import { retentionInfo } from '../../lib/retention'
import {
  deriveMemberStatus,
  derivePaymentState,
  formatMoney,
  maskGovernmentId,
} from '../../lib/memberStatus'
import {
  daysFromToday,
  formatDate,
  formatDateRange,
  formatDuration,
  formatTimestamp,
  membershipCountdown,
  membershipProgress,
  parseISODate,
} from '../../lib/dates'
import { PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from '../../lib/constants'
import { cn } from '../../lib/utils'
import type { CurrentMembershipRow, MemberProfileResponse } from '../../types'

export function MemberProfilePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const { refreshUnread } = useNotifications()
  const { business, user } = useAuth()

  const [profile, setProfile] = useState<MemberProfileResponse | null>(null)
  const [current, setCurrent] = useState<CurrentMembershipRow | null>(null)
  const [lifecycle, setLifecycle] = useState<retentionService.MemberLifecycle | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [renewOpen, setRenewOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [deactivateOpen, setDeactivateOpen] = useState(false)
  const [deactivating, setDeactivating] = useState(false)
  const [govIdRevealed, setGovIdRevealed] = useState(false)
  const [lifecycleAction, setLifecycleAction] = useState<
    'reactivate' | 'archive' | 'restore' | null
  >(null)
  const [lifecycleBusy, setLifecycleBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  /** Permanent delete is owner-only (display gate — the RPC re-enforces it). */
  const [myRole, setMyRole] = useState<retentionService.BusinessRole | null>(null)

  useEffect(() => {
    if (!business || !user) return
    void retentionService.getMyBusinessRole(business.id, user.id).then(setMyRole)
  }, [business, user])

  const reload = useCallback(async () => {
    if (!id) return

    setLoading(true)
    setError(null)

    const [profileResult, currentRow, lifecycleResult] = await Promise.all([
      membersService.getMemberProfile(id),
      membersService.getCurrentMembership(id),
      retentionService.getMemberLifecycle(id),
    ])

    if (profileResult.error || !profileResult.data) {
      setError(profileResult.error ?? 'Unable to load this member.')
      setProfile(null)
    } else {
      setProfile(profileResult.data)
      setCurrent(currentRow)
      setLifecycle(lifecycleResult.data ?? null)
    }

    setLoading(false)
  }, [id])

  useEffect(() => {
    void reload()
  }, [reload])

  // Deep link: /members/:id?renew=1 (dashboard quick action) opens the existing
  // renewal modal once the profile has loaded — a single renewal flow, no duplication.
  useEffect(() => {
    if (loading || !profile) return
    if (searchParams.get('renew') !== '1') return

    const next = new URLSearchParams(searchParams)
    next.delete('renew')
    setSearchParams(next, { replace: true })

    if (profile.member.status !== 'inactive') setRenewOpen(true)
  }, [loading, profile, searchParams, setSearchParams])

  /** After a successful renewal: reload profile data AND resolve this member's
   *  now-stale expiry warnings (payment_due / expired → read; never deleted),
   *  then re-sync the header unread badge. */
  function handleRenewed() {
    setRenewOpen(false)
    void reload()

    if (!id) return

    void notificationsService.resolveMemberExpiryWarnings(id).then(() => refreshUnread())
  }

  async function onDeactivate() {
    if (!id) return

    setDeactivating(true)

    const err = await membersService.deactivateMember(id)

    setDeactivating(false)
    setDeactivateOpen(false)

    if (err) {
      toast.error(err)
      return
    }

    toast.success('Member deactivated. Their records are retained.')
    void reload()
  }

  /**
   * Reactivate / archive / restore — security lives in the Phase 5 RPCs.
   *
   * Important:
   * Capture the action before clearing lifecycleAction so the success toast
   * cannot accidentally evaluate against null.
   */
  async function runLifecycleAction() {
    if (!id || !lifecycleAction || lifecycleBusy) return

    const action = lifecycleAction

    setLifecycleBusy(true)

    const err =
      action === 'reactivate'
        ? await retentionService.reactivateMember(id)
        : action === 'archive'
          ? await retentionService.archiveMember(id)
          : await retentionService.restoreMember(id)

    setLifecycleBusy(false)
    setLifecycleAction(null)

    if (err) {
      toast.error(err)
      return
    }

    toast.success(
      action === 'reactivate'
        ? 'Member reactivated.'
        : action === 'archive'
          ? 'Member archived. History is fully preserved.'
          : 'Member restored to the review lane.',
    )

    void reload()
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl">
        <ProfileSkeleton />
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-4xl">
        <Card>
          <EmptyState
            icon={UserRoundX}
            title="Member unavailable"
            description={error ?? 'This member could not be found.'}
            action={
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => void reload()}>
                  Try again
                </Button>

                <Link to="/members">
                  <Button variant="ghost" size="sm">
                    Back to members
                  </Button>
                </Link>
              </div>
            }
          />
        </Card>
      </div>
    )
  }

  const { member, memberships, payments } = profile

  // ── Derived display values ────────────────────────────────────────────────

  const latestEndDate =
    memberships.length > 0
      ? memberships.reduce(
          (max, m) => (m.end_date > max ? m.end_date : max),
          memberships[0].end_date,
        )
      : null

  const derivedStatus = deriveMemberStatus(member.status, latestEndDate)

  const currentPayments = current
    ? payments.filter((p) => p.membership_id === current.membership_id)
    : []

  const collectedNow = currentPayments
    .filter((p) => p.payment_status === 'paid' || p.payment_status === 'partial')
    .reduce((sum, p) => sum + Number(p.amount), 0)

  const currentFee = current ? Number(current.fee_amount) : null
  const remainingNow = currentFee !== null ? Math.max(currentFee - collectedNow, 0) : 0
  const paymentState = derivePaymentState(currentFee, collectedNow)

  const lifetimeCollected = payments
    .filter((p) => p.payment_status === 'paid' || p.payment_status === 'partial')
    .reduce((sum, p) => sum + Number(p.amount), 0)

  const isInactive = member.status === 'inactive'
  const archived = lifecycle?.archived_at != null

  const retention = retentionInfo(
    isInactive ? (lifecycle?.deactivated_at ?? null) : null,
    business?.retention_days,
  )

  const progress = current
    ? membershipProgress(current.start_date, current.end_date)
    : 0

  const progressTone =
    current?.status === 'expired'
      ? 'bg-rose-500/70'
      : current && current.days_remaining <= 7
        ? 'bg-amber-400/80'
        : 'bg-brand-500'

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to="/members"
        className="inline-flex items-center gap-1.5 rounded text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to members
      </Link>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-gradient-to-br from-ink-850 to-ink-900 p-5 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-8 -top-14 h-44 w-44 rounded-full bg-brand-500/[0.07] blur-3xl"
        />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <MemberAvatar path={member.photo_url} name={member.name} size="xl" />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="truncate text-xl font-semibold tracking-tight text-zinc-50">
                {member.name}
              </h2>

              <MemberStatusChip status={derivedStatus} />

              {archived && <Badge tone="gold">Archived</Badge>}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-zinc-500">
              <span className="font-mono text-[12px] text-zinc-400">
                {member.member_code}
              </span>

              <a
                href={`tel:${member.phone}`}
                className="inline-flex items-center gap-1.5 rounded transition-colors hover:text-brand-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden />
                {member.phone}
              </a>

              <span className="text-zinc-600">
                Member since {formatTimestamp(member.created_at)}
              </span>
            </div>
          </div>
        </div>

        {/* Quick actions */}
        <div className="relative mt-5 flex flex-wrap gap-2 border-t border-white/[0.06] pt-4">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/members/${member.id}/edit`)}
          >
            <Pencil className="h-4 w-4" aria-hidden />
            Edit Member
          </Button>

          <Button
            size="sm"
            onClick={() => setRenewOpen(true)}
            disabled={isInactive}
          >
            <RefreshCcw className="h-4 w-4" aria-hidden />
            {current ? 'Renew Membership' : 'Add Membership'}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPaymentOpen(true)}
            disabled={!current || isInactive}
            title={!current ? 'No current membership to attach a payment to' : undefined}
          >
            <CreditCard className="h-4 w-4" aria-hidden />
            Add Payment
          </Button>

          {!isInactive ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDeactivateOpen(true)}
              className="text-rose-300/90 hover:bg-rose-500/[0.08] hover:text-rose-300 sm:ml-auto"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              Deactivate
            </Button>
          ) : archived ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setLifecycleAction('restore')}
              >
                <ArchiveRestore className="h-4 w-4" aria-hidden />
                Restore from archive
              </Button>

              {retention.eligible && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteOpen(true)}
                  disabled={myRole !== 'owner'}
                  title={
                    myRole === 'owner'
                      ? undefined
                      : 'Only the business owner can permanently delete members'
                  }
                  className="text-rose-300/90 hover:bg-rose-500/[0.08] hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete permanently
                </Button>
              )}
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setLifecycleAction('reactivate')}
              >
                <UserRoundCheck className="h-4 w-4" aria-hidden />
                Reactivate
              </Button>

              {retention.eligible && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLifecycleAction('archive')}
                  className="text-amber-200/90 hover:bg-amber-400/[0.08] hover:text-amber-100"
                >
                  <Archive className="h-4 w-4" aria-hidden />
                  Archive
                </Button>
              )}
            </>
          )}
        </div>
      </section>

      {/* ── Lifecycle ─────────────────────────────────────────────────────── */}
      {isInactive && (
        <section aria-label="Member lifecycle">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-200">
                Lifecycle
              </h3>

              <Badge tone={archived ? 'gold' : 'neutral'}>
                {archived ? 'Archived' : 'Inactive'}
              </Badge>
            </div>

            <dl className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  Deactivated
                </dt>

                <dd className="mt-1 text-sm text-zinc-200">
                  {lifecycle?.deactivated_at
                    ? formatTimestamp(lifecycle.deactivated_at)
                    : 'Not recorded'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  Retention
                </dt>

                <dd
                  className={cn(
                    'mt-1 text-sm',
                    !archived && retention.eligible
                      ? 'font-medium text-amber-200'
                      : 'text-zinc-200',
                  )}
                >
                  {archived
                    ? `${retention.daysInactive} days inactive`
                    : !lifecycle?.deactivated_at
                      ? 'Not started — no deactivation date on record'
                      : retention.eligible
                        ? 'Eligible for archive'
                        : `${retention.daysRemaining} days remaining`}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  {archived ? 'Archived' : 'Eligibility'}
                </dt>

                <dd className="mt-1 text-sm text-zinc-200">
                  {archived
                    ? formatTimestamp(lifecycle?.archived_at ?? '')
                    : retention.eligibleAt
                      ? `From ${formatDate(retention.eligibleAt)}`
                      : '—'}
                </dd>
              </div>
            </dl>

            <p className="mt-4 border-t border-white/[0.06] pt-3 text-[12px] leading-relaxed text-zinc-600">
              Nothing about this member deletes itself. Archiving and permanent deletion are owner
              decisions — from here or the{' '}
              <Link
                to="/archive"
                className="text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
              >
                Archive page
              </Link>
              .
            </p>
          </Card>
        </section>
      )}

      {/* ── Current membership ─────────────────────────────────────────────── */}
      <section aria-label="Current membership">
        {current ? (
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  Current membership
                </p>

                <h3 className="mt-1 text-lg font-semibold text-zinc-50">
                  {current.plan_name ?? 'Membership'}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <PaymentStateChip state={paymentState} />

                <Badge
                  tone={
                    current.status === 'expired'
                      ? 'rose'
                      : current.status === 'upcoming'
                        ? 'amber'
                        : 'brand'
                  }
                >
                  {current.status === 'expired'
                    ? 'Expired'
                    : current.status === 'upcoming'
                      ? 'Starts ' + formatDate(current.start_date)
                      : 'Active'}
                </Badge>
              </div>
            </div>

            {/* Progress */}
            <div className="mt-5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-zinc-400">
                  {formatDateRange(current.start_date, current.end_date)}
                </span>

                <span
                  className={cn(
                    'font-semibold',
                    current.status === 'expired'
                      ? 'text-rose-300'
                      : current.days_remaining <= 7
                        ? 'text-amber-200'
                        : 'text-brand-300',
                  )}
                >
                  {membershipCountdown(current.days_remaining)}
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Membership period elapsed"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700"
              >
                <div
                  className={cn(
                    'h-full rounded-full transition-[width] duration-300',
                    progressTone,
                  )}
                  style={{ width: `${Math.max(2, progress * 100)}%` }}
                />
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-4">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  Fee
                </dt>
                <dd className="mt-1 text-sm font-semibold text-zinc-100">
                  {formatMoney(current.fee_amount)}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  Collected
                </dt>
                <dd className="mt-1 text-sm font-semibold text-brand-300">
                  {formatMoney(collectedNow)}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  Remaining
                </dt>
                <dd className="mt-1 text-sm font-semibold text-amber-200/90">
                  {formatMoney(remainingNow)}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  Lifetime
                </dt>
                <dd className="mt-1 text-sm font-semibold text-zinc-100">
                  {formatMoney(lifetimeCollected)}
                </dd>
              </div>
            </dl>
          </Card>
        ) : (
          <Card>
            <EmptyState
              compact
              icon={Wallet}
              title="No membership yet"
              description="Add a membership to start tracking dates, fees and payments for this member."
              action={
                <Button
                  size="sm"
                  onClick={() => setRenewOpen(true)}
                  disabled={isInactive}
                >
                  Add membership
                </Button>
              }
            />
          </Card>
        )}
      </section>

      {/* ── Details ────────────────────────────────────────────────────────── */}
      {(member.address || member.government_id) && (
        <Card className="p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-zinc-200">
            Details
          </h3>

          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            {member.address && (
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  Address
                </dt>

                <dd className="mt-1 text-sm leading-relaxed text-zinc-300">
                  {member.address}
                </dd>
              </div>
            )}

            {member.government_id && (
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  Government ID
                </dt>

                <dd className="mt-1 flex items-center gap-2 text-sm">
                  <span className="font-mono text-zinc-300">
                    {govIdRevealed
                      ? member.government_id
                      : maskGovernmentId(member.government_id)}
                  </span>

                  <button
                    type="button"
                    onClick={() => setGovIdRevealed((s) => !s)}
                    aria-label={
                      govIdRevealed
                        ? 'Hide government ID'
                        : 'Show government ID'
                    }
                    aria-pressed={govIdRevealed}
                    className="rounded-md p-1 text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                  >
                    {govIdRevealed ? (
                      <EyeOff className="h-4 w-4" aria-hidden />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden />
                    )}
                  </button>
                </dd>
              </div>
            )}
          </dl>
        </Card>
      )}

      {/* ── Membership history ─────────────────────────────────────────────── */}
      <section aria-label="Membership history">
        <Card className="overflow-hidden">
          <div className="border-b border-white/[0.06] px-5 py-4">
            <h3 className="text-sm font-semibold text-zinc-200">
              Membership history
            </h3>

            <p className="mt-0.5 text-[12px] text-zinc-600">
              Every renewal creates a new record — history is never overwritten.
            </p>
          </div>

          {memberships.length === 0 ? (
            <EmptyState
              compact
              icon={RefreshCcw}
              title="No memberships on record"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-600">
                    <th scope="col" className="py-3 pl-5 pr-3 font-semibold">
                      Plan
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Period
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Duration
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Fee
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-5 font-semibold">
                      Status
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {memberships.map((m) => {
                    const activeDisplay =
                      parseISODate(m.start_date).getTime() > Date.now()
                        ? 'upcoming'
                        : daysFromToday(m.end_date) < 0
                          ? 'expired'
                          : 'active'

                    return (
                      <tr
                        key={m.id}
                        className="border-t border-white/[0.05]"
                      >
                        <td className="py-3.5 pl-5 pr-3 text-[13px] font-medium text-zinc-200">
                          {m.plan_name ?? '—'}
                        </td>

                        <td className="px-3 py-3.5 text-[13px] text-zinc-400">
                          {formatDateRange(m.start_date, m.end_date)}
                        </td>

                        <td className="px-3 py-3.5 text-[13px] text-zinc-400">
                          {formatDuration(m.duration_months)}
                        </td>

                        <td className="px-3 py-3.5 text-[13px] text-zinc-300">
                          {formatMoney(m.fee_amount)}
                        </td>

                        <td className="py-3.5 pl-3 pr-5">
                          <MembershipStatusChip
                            dbStatus={m.status}
                            activeDisplay={activeDisplay}
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      {/* ── Payment history ────────────────────────────────────────────────── */}
      <section aria-label="Payment history">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-200">
                Payment history
              </h3>

              <p className="mt-0.5 text-[12px] text-zinc-600">
                {currentFee !== null
                  ? `Current membership: ${formatMoney(collectedNow)} collected of ${formatMoney(currentFee)} — ${formatMoney(remainingNow)} remaining.`
                  : 'No active fee to collect.'}
              </p>
            </div>
          </div>

          {payments.length === 0 ? (
            <EmptyState
              compact
              icon={CreditCard}
              title="No payments recorded yet"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead>
                  <tr className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-600">
                    <th scope="col" className="py-3 pl-5 pr-3 font-semibold">
                      Date
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Amount
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Type
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Method
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Status
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-5 font-semibold">
                      Notes
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {payments.map((p) => (
                    <tr
                      key={p.id}
                      className="border-t border-white/[0.05]"
                    >
                      <td className="py-3.5 pl-5 pr-3 text-[13px] text-zinc-300">
                        {formatTimestamp(p.payment_date)}
                      </td>

                      <td className="px-3 py-3.5 text-[13px] font-semibold text-zinc-100">
                        {formatMoney(p.amount)}
                      </td>

                      <td className="px-3 py-3.5 text-[13px] text-zinc-400">
                        {PAYMENT_TYPE_LABELS[p.payment_type] ?? p.payment_type}
                      </td>

                      <td className="px-3 py-3.5 text-[13px] text-zinc-400">
                        {PAYMENT_METHOD_LABELS[p.payment_method] ??
                          p.payment_method}
                      </td>

                      <td className="px-3 py-3.5">
                        <PaymentStatusChip status={p.payment_status} />
                      </td>

                      <td className="max-w-[220px] truncate py-3.5 pl-3 pr-5 text-[13px] text-zinc-500">
                        {p.notes ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      {/* ── Modals ─────────────────────────────────────────────────────────── */}
      {id && (
        <>
          <RenewModal
            open={renewOpen}
            onClose={() => setRenewOpen(false)}
            memberId={id}
            latestEndDate={latestEndDate}
            onRenewed={handleRenewed}
          />

          {current && (
            <AddPaymentModal
              open={paymentOpen}
              onClose={() => setPaymentOpen(false)}
              memberId={id}
              membershipId={current.membership_id}
              feeAmount={currentFee ?? 0}
              collected={collectedNow}
              onAdded={() => {
                setPaymentOpen(false)
                void reload()
              }}
            />
          )}

          <ConfirmDialog
            open={lifecycleAction === 'reactivate'}
            onCancel={() => setLifecycleAction(null)}
            onConfirm={() => void runLifecycleAction()}
            title="Reactivate member?"
            confirmLabel="Reactivate"
            loading={lifecycleBusy}
            danger={false}
            body={
              <>
                Reactivate{' '}
                <span className="font-semibold text-zinc-200">
                  {member.name}
                </span>
                ?
                <span className="mt-2 block">
                  They return to the active directory immediately. Adding or
                  renewing a membership stays a separate step.
                </span>
              </>
            }
          />

          <ConfirmDialog
            open={lifecycleAction === 'archive'}
            onCancel={() => setLifecycleAction(null)}
            onConfirm={() => void runLifecycleAction()}
            title="Archive member?"
            confirmLabel="Archive"
            loading={lifecycleBusy}
            danger={false}
            body={
              <>
                Archive{' '}
                <span className="font-semibold text-zinc-200">
                  {member.name}
                </span>
                ?
                <span className="mt-2 block">
                  Nothing is deleted — their full history is preserved and
                  they can be restored at any time.
                </span>
              </>
            }
          />

          <ConfirmDialog
            open={lifecycleAction === 'restore'}
            onCancel={() => setLifecycleAction(null)}
            onConfirm={() => void runLifecycleAction()}
            title="Restore archived member?"
            confirmLabel="Restore"
            loading={lifecycleBusy}
            danger={false}
            body={
              <>
                Restore{' '}
                <span className="font-semibold text-zinc-200">
                  {member.name}
                </span>{' '}
                to the review lane?
                <span className="mt-2 block">
                  They stay inactive — reactivation is a separate, explicit
                  step.
                </span>
              </>
            }
          />

          <PermanentDeleteModal
            open={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            member={{
              id: member.id,
              name: member.name,
              member_code: member.member_code,
            }}
            onDeleted={() => {
              void refreshUnread()
              navigate('/members')
            }}
          />

          <ConfirmDialog
            open={deactivateOpen}
            onCancel={() => setDeactivateOpen(false)}
            onConfirm={() => void onDeactivate()}
            title="Deactivate member?"
            confirmLabel="Deactivate"
            loading={deactivating}
            loadingLabel="Deactivating…"
            body={
              <>
                Are you sure you want to deactivate{' '}
                <span className="font-semibold text-zinc-200">
                  {member.name}
                </span>
                ?
                <span className="mt-2 block">
                  Nothing is deleted — their details, membership history and
                  payment history are fully retained, and you can reactivate
                  them later. They simply stop counting as an active member.
                </span>
              </>
            }
          />
        </>
      )}
    </div>
  )
}