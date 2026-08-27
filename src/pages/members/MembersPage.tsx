import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, Plus, Search, SearchX, Users, X } from 'lucide-react'
import { useMembersDirectory } from '../../hooks/useMembersDirectory'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import type { DirectoryFilter, DirectorySort } from '../../services/members.service'
import { formatDate } from '../../lib/dates'
import { cn } from '../../lib/utils'
import { Card, EmptyState } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { MemberAvatar } from '../../components/members/MemberAvatar'
import { MemberStatusChip, PaymentStateChip } from '../../components/members/chips'
import { MemberCardsSkeleton, MembersTableSkeleton } from '../../components/ui/Skeleton'
import type { DirectoryRow } from '../../types'

const FILTERS: ReadonlyArray<{ value: DirectoryFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'expiring', label: 'Expiring Soon' },
  { value: 'expired', label: 'Expired' },
  { value: 'inactive', label: 'Inactive' },
]

const SORTS: ReadonlyArray<{ value: DirectorySort; label: string }> = [
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'expiry', label: 'Expiry date' },
]

function DesktopRow({ row, onOpen }: { row: DirectoryRow; onOpen: () => void }) {
  const { member, membership } = row
  return (
    <tr
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen()
      }}
      tabIndex={0}
      className="cursor-pointer border-t border-white/[0.05] transition-colors duration-150 hover:bg-white/[0.025] focus:outline-none focus-visible:bg-white/[0.04]"
    >
      <td className="py-3 pl-5 pr-3">
        <div className="flex items-center gap-3">
          <MemberAvatar path={member.photo_url} name={member.name} size="sm" />
          <div className="min-w-0">
            <Link
              to={`/members/${member.id}`}
              onClick={(e) => e.stopPropagation()}
              className="block truncate text-sm font-medium text-zinc-100 transition-colors hover:text-brand-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
            >
              {member.name}
            </Link>
            <p className="truncate font-mono text-[11px] text-zinc-600">{member.member_code}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3 text-[13px] text-zinc-400">{member.phone}</td>
      <td className="px-3 py-3 text-[13px] text-zinc-400">{membership?.plan_name ?? '—'}</td>
      <td className="px-3 py-3 text-[13px] text-zinc-500">
        {membership ? formatDate(membership.start_date) : '—'}
      </td>
      <td className="px-3 py-3 text-[13px] text-zinc-300">
        {membership ? formatDate(membership.end_date) : '—'}
      </td>
      <td className="px-3 py-3">
        <MemberStatusChip status={row.derivedStatus} />
      </td>
      <td className="px-3 py-3">
        <PaymentStateChip state={row.paymentState} />
      </td>
      <td className="py-3 pl-3 pr-5">
        <ChevronRight className="ml-auto h-4 w-4 text-zinc-600" aria-hidden />
      </td>
    </tr>
  )
}

function MobileCard({ row }: { row: DirectoryRow }) {
  const { member, membership } = row
  return (
    <Link
      to={`/members/${member.id}`}
      className="block rounded-xl border border-white/[0.06] bg-ink-900 p-4 transition-colors duration-150 hover:border-white/[0.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
    >
      <div className="flex items-center gap-3">
        <MemberAvatar path={member.photo_url} name={member.name} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-zinc-100">{member.name}</p>
          <p className="truncate font-mono text-[11px] text-zinc-600">
            {member.member_code} · {member.phone}
          </p>
        </div>
        <MemberStatusChip status={row.derivedStatus} />
      </div>
      <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-white/[0.05] pt-3 text-[12px]">
        <span className="truncate text-zinc-400">
          {membership?.plan_name ?? 'No plan'}
          {membership && (
            <span className="text-zinc-600"> · expires {formatDate(membership.end_date)}</span>
          )}
        </span>
        <PaymentStateChip state={row.paymentState} />
      </div>
    </Link>
  )
}

export function MembersPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  const [filter, setFilter] = useState<DirectoryFilter>('all')
  const [sort, setSort] = useState<DirectorySort>('newest')

  const debouncedSearch = useDebouncedValue(search.trim(), 300)

  const query = useMemo(
    () => ({ search: debouncedSearch, filter, sort }),
    [debouncedSearch, filter, sort],
  )

  // Keep ?q= in the URL so searches are shareable / survive refresh.
  useEffect(() => {
    const params = new URLSearchParams()
    if (debouncedSearch) params.set('q', debouncedSearch)
    setSearchParams(params, { replace: true })
  }, [debouncedSearch, setSearchParams])

  const { rows, loading, loadingMore, error, hasMore, total, loadMore } =
    useMembersDirectory(query)

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Members</h2>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[12px] font-medium text-zinc-400">
            {total === null ? '…' : total} {total === 1 ? 'member' : 'members'}
          </span>
        </div>
        <Button onClick={() => navigate('/members/new')}>
          <Plus className="h-4 w-4" aria-hidden />
          Add Member
        </Button>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1 lg:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone or member ID…"
            aria-label="Search members"
            autoComplete="off"
            className="h-10 w-full rounded-lg border border-white/[0.08] bg-ink-800/80 pl-9 pr-9 text-sm text-zinc-100 placeholder:text-zinc-600 transition-colors duration-150 focus:border-brand-500/50 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-wrap items-center gap-1.5" role="group" aria-label="Filter members">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              aria-pressed={filter === f.value}
              className={cn(
                'rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                filter === f.value
                  ? 'border-brand-500/30 bg-brand-500/10 text-brand-300'
                  : 'border-white/[0.08] bg-ink-800/60 text-zinc-400 hover:border-white/[0.14] hover:text-zinc-200',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <label className="relative lg:ml-auto">
          <span className="sr-only">Sort members</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as DirectorySort)}
            className="h-10 w-full appearance-none rounded-lg border border-white/[0.08] bg-ink-800/80 pl-3 pr-9 text-[13px] font-medium text-zinc-300 transition-colors duration-150 focus:border-brand-500/50 focus:outline-none focus:ring-2 focus:ring-brand-500/20 lg:w-auto"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                Sort: {s.label}
              </option>
            ))}
          </select>
          <ChevronRight
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 rotate-90 text-zinc-600"
            aria-hidden
          />
        </label>
      </div>

      {/* Error surface */}
      {error && !loading && (
        <Card className="p-5 text-sm text-rose-300" role="alert">
          {error}
        </Card>
      )}

      {/* Empty states */}
      {!loading && !error && rows.length === 0 && (
        <Card>
          {total !== 0 || debouncedSearch || filter !== 'all' ? (
            <EmptyState
              icon={SearchX}
              title="No members match"
              description={
                debouncedSearch
                  ? `Nothing found for “${debouncedSearch}”. Check the spelling or try a phone number.`
                  : 'No members have this status right now.'
              }
              action={
                debouncedSearch ? (
                  <Button variant="secondary" size="sm" onClick={() => setSearch('')}>
                    Clear search
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <EmptyState
              icon={Users}
              title="No members yet"
              description="Add your first member to get started — their membership, plan and payment are set up in one step."
              action={
                <Button size="sm" onClick={() => navigate('/members/new')}>
                  <Plus className="h-4 w-4" aria-hidden />
                  Add your first member
                </Button>
              }
            />
          )}
        </Card>
      )}

      {/* Desktop table */}
      {rows.length > 0 && (
        <Card className="hidden overflow-hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-600">
                  <th scope="col" className="py-3 pl-5 pr-3 font-semibold">Member</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Phone</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Plan</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Start</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Expiry</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Payment</th>
                  <th scope="col" className="py-3 pl-3 pr-5"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <DesktopRow
                    key={row.member.id}
                    row={row}
                    onOpen={() => navigate(`/members/${row.member.id}`)}
                  />
                ))}
                {loading && <MembersTableSkeleton rows={4} />}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Mobile cards */}
      <div className="md:hidden">
        {loading && rows.length === 0 && <MemberCardsSkeleton />}
        {rows.length > 0 && (
          <div className="space-y-3">
            {rows.map((row) => (
              <MobileCard key={row.member.id} row={row} />
            ))}
          </div>
        )}
      </div>

      {/* Load more */}
      {rows.length > 0 && (
        <div className="flex flex-col items-center gap-2 pt-1">
          <p className="text-[12px] text-zinc-600">Showing {rows.length} members</p>
          {(hasMore || loadingMore) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={loadMore}
              loading={loadingMore}
              loadingText="Loading…"
            >
              Load more
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
