import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronRight as OpenIcon,
  CreditCard,
  Hourglass,
  Search,
  Wallet,
  X,
  Plus,
  ReceiptText,
} from 'lucide-react'
import { Card, EmptyState } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Select, Input } from '../../components/ui/Input'
import { Skeleton } from '../../components/ui/Skeleton'
import { PaymentStatusChip } from '../../components/members/chips'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import {
  getPaymentOverviewStats,
  listPayments,
  PAYMENTS_PAGE_SIZE,
  type PaymentListRow,
  type PaymentOverviewStats,
  type PaymentSort,
} from '../../services/payments.service'
import { formatMoney } from '../../lib/memberStatus'
import { formatDate, formatTimestamp } from '../../lib/dates'
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS, PAYMENT_STATUSES, PAYMENT_TYPE_LABELS } from '../../lib/constants'
import { cn } from '../../lib/utils'
import { RecordExternalPaymentModal } from '../../components/members/RecordExternalPaymentModal'
import { downloadPaymentReceiptPdf } from '../../lib/exportReports'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { getReportData, type ReportMember, type ReportMembership } from '../../services/reports.service'
import type { PaymentMethod, PaymentStatus, PaymentType } from '../../types'

const SORTS: ReadonlyArray<{ value: PaymentSort; label: string }> = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'amount_desc', label: 'Amount (high → low)' },
  { value: 'amount_asc', label: 'Amount (low → high)' },
]

function StatCard({
  label,
  value,
  icon: Icon,
  accentClass,
}: {
  label: string
  value: number | null
  icon: typeof Wallet
  accentClass: string
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">{label}</p>
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg border', accentClass)}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
      </div>
      {value === null ? (
        <Skeleton className="mt-3 h-7 w-24" />
      ) : (
        <p className="mt-3 text-xl font-semibold tracking-tight text-zinc-50">{formatMoney(value)}</p>
      )}
    </Card>
  )
}

function RowsSkeleton() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <tr key={i} className="border-t border-white/[0.05]">
          {Array.from({ length: 7 }).map((__, j) => (
            <td key={j} className="px-3 py-3.5 first:pl-5 last:pr-5">
              <Skeleton className="h-3.5 w-full max-w-[120px]" />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

export function PaymentsPage() {
  const navigate = useNavigate()
  const { business, user } = useAuth()
  const [isOwner, setIsOwner] = useState(false)

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | PaymentStatus>('all')
  const [method, setMethod] = useState<'all' | PaymentMethod>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sort, setSort] = useState<PaymentSort>('newest')
  const [page, setPage] = useState(0)

  const debouncedSearch = useDebouncedValue(search.trim(), 300)

  const [stats, setStats] = useState<PaymentOverviewStats>({ today: null, month: null, pending: null })
  const [rows, setRows] = useState<PaymentListRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [externalOpen, setExternalOpen] = useState(false)
  const [reportMembers, setReportMembers] = useState<ReportMember[]>([])
  const [reportMemberships, setReportMemberships] = useState<ReportMembership[]>([])
  const [externalLoading, setExternalLoading] = useState(false)

  useEffect(() => {
    if (!business?.id || !user?.id) return
    void supabase.from('business_users').select('role').eq('business_id', business.id).eq('user_id', user.id).maybeSingle().then(({ data }) => setIsOwner(data?.role === 'owner'))
  }, [business?.id, user?.id])

  // Overview cards — existing stats RPC (today/pending) + bounded month sum
  useEffect(() => {
    void getPaymentOverviewStats().then(setStats)
  }, [])

  // Reset to first page whenever the query changes
  useEffect(() => {
    setPage(0)
  }, [debouncedSearch, status, method, from, to, sort])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const result = await listPayments({
      search: debouncedSearch,
      status,
      method,
      from: from || undefined,
      to: to || undefined,
      sort,
      page,
      pageSize: PAYMENTS_PAGE_SIZE,
    })
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to load payments. Please try again.')
      setRows([])
      setTotal(0)
    } else {
      setRows(result.data.rows)
      setTotal(result.data.total)
    }
    setLoading(false)
  }, [debouncedSearch, status, method, from, to, sort, page])

  useEffect(() => {
    void load()
  }, [load])

  const totalPages = Math.max(1, Math.ceil(total / PAYMENTS_PAGE_SIZE))
  const rangeStart = total === 0 ? 0 : page * PAYMENTS_PAGE_SIZE + 1
  const rangeEnd = Math.min((page + 1) * PAYMENTS_PAGE_SIZE, total)

  const hasActiveFilters =
    debouncedSearch !== '' || status !== 'all' || method !== 'all' || from !== '' || to !== ''

  async function openExternalPayment() {
    setExternalLoading(true)
    const result = await getReportData({})
    setExternalLoading(false)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to load members for external payment.')
      return
    }
    setReportMembers(result.data.members)
    setReportMemberships(result.data.memberships)
    setExternalOpen(true)
  }

  const clearFilters = () => {
    setSearch('')
    setStatus('all')
    setMethod('all')
    setFrom('')
    setTo('')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Payments</h2>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[12px] font-medium text-zinc-400">
            {total} {total === 1 ? 'record' : 'records'}
          </span>
        </div>
        {isOwner && (
          <Button onClick={() => void openExternalPayment()} disabled={externalLoading}>
            {externalLoading ? <Hourglass className="h-4 w-4 animate-pulse" /> : <Plus className="h-4 w-4" />}
            Record External Payment
          </Button>
        )}
      </div>

      {/* Overview */}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Today's Collection"
          value={stats.today}
          icon={Wallet}
          accentClass="border-gold-400/20 bg-gold-400/[0.08] text-gold-300"
        />
        <StatCard
          label="This Month's Collection"
          value={stats.month}
          icon={CalendarDays}
          accentClass="border-brand-500/20 bg-brand-500/[0.08] text-brand-300"
        />
        <StatCard
          label="Pending Amount"
          value={stats.pending}
          icon={Hourglass}
          accentClass="border-orange-400/15 bg-orange-400/[0.06] text-orange-200/90"
        />
      </div>

      {/* Filters */}
      <div className="grid gap-3 xl:grid-cols-[minmax(220px,1fr)_repeat(4,auto)] xl:items-end">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search member name, phone or ID…"
            aria-label="Search payments by member"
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

        <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as 'all' | PaymentStatus)}>
          <option value="all">All statuses</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>

        <Select aria-label="Filter by method" value={method} onChange={(e) => setMethod(e.target.value as 'all' | PaymentMethod)}>
          <option value="all">All methods</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-2 gap-2">
          <Input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>

        <Select aria-label="Sort payments" value={sort} onChange={(e) => setSort(e.target.value as PaymentSort)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              Sort: {s.label}
            </option>
          ))}
        </Select>
      </div>

      {error && !loading && (
        <Card className="p-5 text-sm text-rose-300" role="alert">
          {error}
        </Card>
      )}

      {/* Table */}
      <Card className="overflow-hidden">
        {!error && !loading && rows.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title={hasActiveFilters ? 'No payments match these filters' : 'No payments recorded yet'}
            description={
              hasActiveFilters
                ? 'Try widening the date range or clearing some filters.'
                : 'Payments appear here when you add members, record dues, or renew memberships.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-600">
                  <th scope="col" className="py-3 pl-5 pr-3 font-semibold">Member</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Amount</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Date</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Type</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Method</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Membership</th>
                  <th scope="col" className="py-3 pl-3 pr-5"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <RowsSkeleton />
                ) : (
                  rows.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => navigate(`/members/${p.member_id}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') navigate(`/members/${p.member_id}`)
                      }}
                      tabIndex={0}
                      className="cursor-pointer border-t border-white/[0.05] transition-colors duration-150 hover:bg-white/[0.025] focus:outline-none focus-visible:bg-white/[0.04]"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <p className="truncate text-sm font-medium text-zinc-100">{p.member.name}</p>
                        <p className="truncate font-mono text-[11px] text-zinc-600">
                          {p.member.member_code} · {p.member.phone}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-sm font-semibold text-zinc-100">
                        {formatMoney(p.amount)}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-zinc-400">
                        {formatTimestamp(p.payment_date)}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-zinc-400">
                        {PAYMENT_TYPE_LABELS[p.payment_type as PaymentType] ?? p.payment_type}
                      </td>
                      <td className="px-3 py-3 text-[13px] text-zinc-400">
                        {PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method}
                      </td>
                      <td className="px-3 py-3">
                        <PaymentStatusChip status={p.payment_status} />
                      </td>
                      <td className="px-3 py-3 text-[13px] text-zinc-400">
                        {p.membership ? (
                          <>
                            {p.membership.plan_name ?? 'Membership'}
                            <span className="block text-[11px] text-zinc-600">
                              until {formatDate(p.membership.end_date)}
                            </span>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            title="Download receipt"
                            aria-label={`Download receipt for ${p.member.name}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              downloadPaymentReceiptPdf({
                                filename: `luna-receipt-${p.id}.pdf`,
                                businessName: business?.name ?? 'LUNA MANAGEMENT',
                                memberName: p.member.name,
                                memberCode: p.member.member_code,
                                amount: p.amount,
                                paymentDate: p.payment_date,
                                paymentMethod: PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method,
                                paymentType: PAYMENT_TYPE_LABELS[p.payment_type as PaymentType] ?? p.payment_type,
                                status: p.payment_status,
                                note: p.notes,
                              })
                            }}
                            className="rounded-lg p-2 text-zinc-600 transition hover:bg-brand-500/[0.06] hover:text-brand-300"
                          >
                            <ReceiptText className="h-4 w-4" />
                          </button>
                          <OpenIcon className="h-4 w-4 text-zinc-600" aria-hidden />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-3.5">
            <p className="text-[12px] text-zinc-600">
              Showing <span className="font-medium text-zinc-300">{rangeStart}–{rangeEnd}</span> of{' '}
              <span className="font-medium text-zinc-300">{total}</span>
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0 || loading}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Button>
              <span className="text-[12px] text-zinc-500">
                Page {page + 1} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1 || loading}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Mobile hint for empty-heavy UIs */}
      {total > 0 && (
        <p className="text-center text-[12px] text-zinc-600 md:hidden">
          Tip: open a row to view that member's full payment history.
        </p>
      )}

      <RecordExternalPaymentModal
        open={externalOpen}
        onClose={() => setExternalOpen(false)}
        members={reportMembers}
        memberships={reportMemberships}
        onAdded={() => {
          setExternalOpen(false)
          void load()
          void getPaymentOverviewStats().then(setStats)
        }}
      />
    </div>
  )
}
