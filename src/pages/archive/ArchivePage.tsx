import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Hourglass,
  ShieldCheck,
  Trash2,
  UserRoundCheck,
} from 'lucide-react'
import { Card, EmptyState } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { Skeleton } from '../../components/ui/Skeleton'
import { MemberAvatar } from '../../components/members/MemberAvatar'
import { PermanentDeleteModal } from '../../components/members/PermanentDeleteModal'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useNotifications } from '../../context/NotificationsContext'
import * as retentionService from '../../services/retention.service'
import type { LaneMember } from '../../services/retention.service'
import { retentionInfo } from '../../lib/retention'
import { formatDate, formatTimestamp } from '../../lib/dates'
import { cn } from '../../lib/utils'

/**
 * /archive — the retention review page (Phase 5).
 * A. Inactive members (candidate lane, countdown shown)
 * B. Eligible for archive (server-computed via get_archive_candidates)
 * C. Archived (restore / permanent delete)
 * Eligibility is DECIDED by the backend RPCs; the page only renders and
 * pre-gates buttons. Nothing here deletes automatically — the owner always
 * makes the final decision.
 */

type PendingAction = {
  kind: 'reactivate' | 'archive' | 'restore'
  member: { id: string; name: string }
} | null

function LaneRow({
  member,
  right,
  onView,
}: {
  member: LaneMember
  right: React.ReactNode
  onView: (id: string) => void
}) {
  return (
    <li className="flex items-center transition-colors duration-150 hover:bg-white/[0.025]">
      <button
        type="button"
        onClick={() => onView(member.id)}
        className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-5 text-left focus:outline-none focus-visible:bg-white/[0.04]"
      >
        <MemberAvatar path={member.photo_url} name={member.name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-zinc-100">{member.name}</p>
          <p className="truncate text-[11px] text-zinc-600">
            <span className="font-mono">{member.member_code}</span> · {member.phone}
          </p>
        </div>
        {right}
        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" aria-hidden />
      </button>
    </li>
  )
}

function MetaLine({ children, tone = 'default' }: { children: React.ReactNode; tone?: 'default' | 'amber' | 'gold' }) {
  return (
    <p
      className={cn(
        'whitespace-nowrap text-right text-[11px] leading-relaxed',
        tone === 'amber' ? 'text-amber-200/80' : tone === 'gold' ? 'text-gold-300/90' : 'text-zinc-500',
      )}
    >
      {children}
    </p>
  )
}

export function ArchivePage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { business, user } = useAuth()
  const { refreshUnread } = useNotifications()
  const retentionDays = business?.retention_days

  const [inactive, setInactive] = useState<LaneMember[] | null>(null)
  const [archived, setArchived] = useState<LaneMember[] | null>(null)
  const [candidates, setCandidates] = useState<retentionService.ArchiveCandidate[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingAction>(null)
  const [acting, setActing] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<LaneMember | null>(null)
  /** Delete affordance is owner-only (display gate — the RPC re-enforces it). */
  const [myRole, setMyRole] = useState<retentionService.BusinessRole | null>(null)
  const canDelete = myRole === 'owner'

  useEffect(() => {
    if (!business || !user) return
    void retentionService.getMyBusinessRole(business.id, user.id).then(setMyRole)
  }, [business, user])

  const load = useCallback(async () => {
    setError(null)
    const [inactiveRes, archivedRes, candidatesRes] = await Promise.all([
      retentionService.listInactiveMembers(),
      retentionService.listArchivedMembers(),
      retentionService.getArchiveCandidates(),
    ])
    const firstError = inactiveRes.error ?? archivedRes.error ?? candidatesRes.error
    if (firstError) {
      setError(firstError)
      setInactive(null)
      setArchived(null)
      setCandidates(null)
      return
    }
    setInactive(inactiveRes.data ?? [])
    setArchived(archivedRes.data ?? [])
    setCandidates(candidatesRes.data ?? [])
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const candidateIds = useMemo(
    () => new Set((candidates ?? []).map((c) => c.member_id)),
    [candidates],
  )
  /** A = inactive lane without the already-eligible members (they're section B). */
  const waiting = useMemo(
    () => (inactive ?? []).filter((m) => !candidateIds.has(m.id)),
    [inactive, candidateIds],
  )

  async function runPending() {
    if (!pending || acting) return

    const action = pending.kind
    const id = pending.member.id

    setActing(true)

    const err =
      action === 'reactivate'
        ? await retentionService.reactivateMember(id)
        : action === 'archive'
          ? await retentionService.archiveMember(id)
          : await retentionService.restoreMember(id)

    setActing(false)
    setPending(null)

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

    void load()
  }

  const loading = inactive === null && error === null

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Archive</h2>
        <p className="mt-1 max-w-2xl text-[13px] text-zinc-500">
          Inactive members become eligible after{' '}
          <span className="font-semibold text-zinc-300">{retentionDays ?? 90} days</span>. Nothing
          here deletes itself — archiving and permanent deletion are always your decision.
        </p>
      </div>

      {error && (
        <Card className="flex items-start justify-between gap-4 p-5" role="alert">
          <p className="text-sm text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="shrink-0 rounded text-[13px] font-medium text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            Retry
          </button>
        </Card>
      )}

      {/* ── A. Inactive members (waiting for eligibility) ─────────────── */}
      <section aria-label="Inactive members">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Hourglass className="h-4 w-4 text-zinc-500" aria-hidden />
              Inactive members
            </h3>
            {waiting.length > 0 && (
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-zinc-500">
                {waiting.length}
              </span>
            )}
          </div>
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : waiting.length === 0 ? (
            <EmptyState
              compact
              icon={ShieldCheck}
              title="No inactive members."
              description="Deactivated members appear here while their retention period runs down."
            />
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {waiting.map((m) => {
                const info = retentionInfo(m.deactivated_at, retentionDays)
                return (
                  <LaneRow
                    key={m.id}
                    member={m}
                    onView={(id) => navigate(`/members/${id}`)}
                    right={
                      <div className="hidden sm:block">
                        <MetaLine>
                          {m.deactivated_at
                            ? `Deactivated ${formatTimestamp(m.deactivated_at)}`
                            : 'Deactivation date not recorded'}
                        </MetaLine>
                        <MetaLine tone={info.daysRemaining <= 7 ? 'amber' : 'default'}>
                          {m.deactivated_at
                            ? `${info.daysInactive} days inactive · ${info.daysRemaining} days retention remaining`
                            : 'Retention not started — no deactivation date on record'}
                        </MetaLine>
                      </div>
                    }
                  />
                )
              })}
            </ul>
          )}
        </Card>
      </section>

      {/* ── B. Eligible for archive (server gate) ──────────────────────── */}
      <section aria-label="Eligible for archive">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Archive className="h-4 w-4 text-amber-200/80" aria-hidden />
              Eligible for archive
            </h3>
            {candidates !== null && candidates.length > 0 && (
              <span className="rounded-full border border-amber-400/20 bg-amber-400/[0.08] px-2 py-0.5 text-[11px] font-medium text-amber-200/90">
                {candidates.length} ready
              </span>
            )}
          </div>
          {loading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : !candidates || candidates.length === 0 ? (
            <EmptyState
              compact
              icon={ShieldCheck}
              title="No members are eligible for archive yet."
              description="Members become eligible automatically once their retention period ends."
            />
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {candidates.map((c) => (
                <li
                  key={c.member_id}
                  className="flex items-center transition-colors duration-150 hover:bg-white/[0.025]"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/members/${c.member_id}`)}
                    className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-5 text-left focus:outline-none focus-visible:bg-white/[0.04]"
                  >
                    <MemberAvatar path={c.photo_url} name={c.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-100">{c.name}</p>
                      <p className="truncate text-[11px] text-zinc-600">
                        <span className="font-mono">{c.member_code}</span> · {c.phone}
                      </p>
                    </div>
                    <div className="hidden sm:block">
                      <MetaLine tone="amber">
                        {c.days_inactive} days inactive · eligible for archive
                      </MetaLine>
                      {c.deactivated_at && (
                        <MetaLine>Deactivated {formatTimestamp(c.deactivated_at)}</MetaLine>
                      )}
                    </div>
                  </button>
                  <div className="mr-3 flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setPending({ kind: 'archive', member: { id: c.member_id, name: c.name } })
                      }
                    >
                      <Archive className="h-4 w-4" aria-hidden />
                      Archive
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setPending({ kind: 'reactivate', member: { id: c.member_id, name: c.name } })
                      }
                    >
                      <UserRoundCheck className="h-4 w-4" aria-hidden />
                      Reactivate
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      {/* ── C. Archived members ────────────────────────────────────────── */}
      <section aria-label="Archived members">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <ArchiveRestore className="h-4 w-4 text-gold-300/80" aria-hidden />
              Archived
            </h3>
            {archived !== null && archived.length > 0 && (
              <span className="rounded-full border border-gold-400/25 bg-gold-400/10 px-2 py-0.5 text-[11px] font-medium text-gold-300">
                {archived.length}
              </span>
            )}
          </div>
          {loading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-12 w-full" />
            </div>
          ) : !archived || archived.length === 0 ? (
            <EmptyState
              compact
              icon={ShieldCheck}
              title="No archived members."
              description="Archived members stay recoverable here until you permanently delete them."
            />
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {archived.map((m) => {
                const info = retentionInfo(m.deactivated_at, retentionDays)
                return (
                  <li
                    key={m.id}
                    className="flex items-center transition-colors duration-150 hover:bg-white/[0.025]"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/members/${m.id}`)}
                      className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-5 text-left focus:outline-none focus-visible:bg-white/[0.04]"
                    >
                      <MemberAvatar path={m.photo_url} name={m.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-zinc-100">{m.name}</p>
                        <p className="truncate text-[11px] text-zinc-600">
                          <span className="font-mono">{m.member_code}</span>
                        </p>
                      </div>
                      <div className="hidden sm:block">
                        {m.archived_at && (
                          <MetaLine tone="gold">Archived {formatTimestamp(m.archived_at)}</MetaLine>
                        )}
                        {info.eligibleAt && (
                          <MetaLine>Eligible for deletion since {formatDate(info.eligibleAt)}</MetaLine>
                        )}
                      </div>
                    </button>
                    <div className="mr-3 flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setPending({ kind: 'restore', member: { id: m.id, name: m.name } })
                        }
                      >
                        <ArchiveRestore className="h-4 w-4" aria-hidden />
                        Restore
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!info.eligible || !canDelete}
                        title={
                          !canDelete
                            ? 'Only the business owner can permanently delete members'
                            : !info.eligible
                              ? 'Retention period has not passed yet'
                              : undefined
                        }
                        onClick={() => setDeleteTarget(m)}
                        className="text-rose-300/90 hover:bg-rose-500/[0.08] hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                        Delete permanently
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </section>

      <p className="text-[11.5px] leading-relaxed text-zinc-600">
        Active members never appear here. Permanent deletion is owner-only and only possible for
        archived members past their retention period — the backend enforces this even if the
        interface is bypassed.{' '}
        <Link
          to="/members"
          className="text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
        >
          Back to member directory
        </Link>
      </p>

      {/* ── Confirmations ─────────────────────────────────────────────── */}
      <ConfirmDialog
        open={pending?.kind === 'archive'}
        onCancel={() => setPending(null)}
        onConfirm={() => void runPending()}
        title="Archive member?"
        confirmLabel="Archive"
        loading={acting}
        danger={false}
        body={
          <>
            Archive <span className="font-semibold text-zinc-200">{pending?.kind === 'archive' ? pending.member.name : ''}</span>?
            <span className="mt-2 block">
              Nothing is deleted — their full membership and payment history is preserved, and you
              can restore them at any time.
            </span>
          </>
        }
      />
      <ConfirmDialog
        open={pending?.kind === 'reactivate'}
        onCancel={() => setPending(null)}
        onConfirm={() => void runPending()}
        title="Reactivate member?"
        confirmLabel="Reactivate"
        loading={acting}
        danger={false}
        body={
          <>
            Reactivate <span className="font-semibold text-zinc-200">{pending?.kind === 'reactivate' ? pending.member.name : ''}</span>?
            <span className="mt-2 block">
              They return to the active directory immediately. A new membership still needs to be
              added or renewed separately.
            </span>
          </>
        }
      />
      <ConfirmDialog
        open={pending?.kind === 'restore'}
        onCancel={() => setPending(null)}
        onConfirm={() => void runPending()}
        title="Restore archived member?"
        confirmLabel="Restore"
        loading={acting}
        danger={false}
        body={
          <>
            Restore <span className="font-semibold text-zinc-200">{pending?.kind === 'restore' ? pending.member.name : ''}</span> to
            the review lane?
            <span className="mt-2 block">
              They stay inactive — reactivating them is a separate, explicit step.
            </span>
          </>
        }
      />
      {deleteTarget && (
        <PermanentDeleteModal
          open={deleteTarget !== null}
          onClose={() => setDeleteTarget(null)}
          member={{ id: deleteTarget.id, name: deleteTarget.name, member_code: deleteTarget.member_code }}
          onDeleted={() => {
            setDeleteTarget(null)
            void load()
            void refreshUnread()
          }}
        />
      )}
    </div>
  )
}
