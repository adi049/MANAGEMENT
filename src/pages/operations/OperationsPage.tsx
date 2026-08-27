import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Armchair,
  Clock3,
  IndianRupee,
  LogIn,
  LogOut,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react'

import { Card, EmptyState } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input, Select, Textarea } from '../../components/ui/Input'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatMoney } from '../../lib/memberStatus'
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
} from '../../lib/constants'
import type { PaymentMethod } from '../../types'
import * as ops from '../../services/operations.service'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'checkins', label: 'Check-in' },
  { id: 'seats', label: 'Seats' },
  { id: 'activity', label: 'Activity log' },
] as const

type Tab = typeof TABS[number]['id']

function today() {
  return new Date().toISOString().slice(0, 10)
}

function money(value: number) {
  return formatMoney(value)
}

export function OperationsPage() {
  const { business } = useAuth()
  const businessId = business?.id

  const [tab, setTab] = useState<Tab>('overview')
  const [summary, setSummary] =
    useState<ops.OperationSummary | null>(null)
  const [expenses, setExpenses] =
    useState<ops.ExpenseRow[]>([])
  const [checkins, setCheckins] =
    useState<ops.CheckinRow[]>([])
  const [members, setMembers] =
    useState<ops.OpsMember[]>([])
  const [seats, setSeats] =
    useState<ops.SeatRow[]>([])
  const [activity, setActivity] =
    useState<ops.ActivityRow[]>([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!businessId) return

    setRefreshing(true)

    const [
      summaryResult,
      expensesResult,
      checkinsResult,
      membersResult,
      seatsResult,
      activityResult,
    ] = await Promise.all([
      ops.getOperationSummary(businessId),
      ops.listExpenses(businessId),
      ops.listCheckins(businessId),
      ops.listOpsMembers(businessId),
      ops.listSeats(businessId),
      ops.listActivity(businessId),
    ])

    const firstError =
      [
        summaryResult,
        expensesResult,
        checkinsResult,
        membersResult,
        seatsResult,
        activityResult,
      ].find((result) => result.error)?.error ?? null

    setError(firstError)

    if (summaryResult.data) {
      setSummary(summaryResult.data)
    }

    if (expensesResult.data) {
      setExpenses(expensesResult.data)
    }

    if (checkinsResult.data) {
      setCheckins(checkinsResult.data)
    }

    if (membersResult.data) {
      setMembers(membersResult.data)
    }

    if (seatsResult.data) {
      setSeats(seatsResult.data)
    }

    if (activityResult.data) {
      setActivity(activityResult.data)
    }

    setLoading(false)
    setRefreshing(false)
  }, [businessId])

  useEffect(() => {
    void load()
  }, [load])

  const activeCheckins = useMemo(
    () => checkins.filter((row) => !row.checked_out_at),
    [checkins],
  )

  if (!businessId) {
    return null
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
            Operations
          </h2>

          <p className="mt-1 text-sm text-zinc-500">
            Run the daily work without jumping between screens.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void load()}
          disabled={refreshing}
        >
          <RefreshCw
            className={
              refreshing
                ? 'h-4 w-4 animate-spin'
                : 'h-4 w-4'
            }
          />
          Refresh
        </Button>
      </div>

      {error && (
        <Card className="border-amber-400/15 bg-amber-400/[0.04] p-4 text-sm text-amber-200">
          {error}. If you just added Operations, run{' '}
          <span className="font-semibold">
            supabase/phase7-business-operations.sql
          </span>{' '}
          once in Supabase.
        </Card>
      )}

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-ink-900 p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${
              tab === item.id
                ? 'bg-white/[0.07] text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <Overview
          summary={summary}
          activeCheckins={activeCheckins.length}
          seats={seats}
          onNavigate={setTab}
        />
      )}

      {tab === 'expenses' && (
        <Expenses
          expenses={expenses}
          businessId={businessId}
          onRefresh={load}
        />
      )}

      {tab === 'checkins' && (
        <Checkins
          checkins={checkins}
          members={members}
          businessId={businessId}
          onRefresh={load}
        />
      )}

      {tab === 'seats' && (
        <Seats
          seats={seats}
          members={members}
          businessId={businessId}
          onRefresh={load}
        />
      )}

      {tab === 'activity' && (
        <ActivityLog
          rows={activity}
          loading={loading}
        />
      )}
    </div>
  )
}

function Overview({
  summary,
  activeCheckins,
  seats,
  onNavigate,
}: {
  summary: ops.OperationSummary | null
  activeCheckins: number
  seats: ops.SeatRow[]
  onNavigate: (tab: Tab) => void
}) {
  const cards = [
    {
      label: 'Total expenses',
      value: summary ? money(summary.expenses) : '—',
      icon: IndianRupee,
    },
    {
      label: "Today's expenses",
      value: summary ? money(summary.todayExpenses) : '—',
      icon: ReceiptIndianRupee,
    },
    {
      label: 'Checked in now',
      value: String(activeCheckins),
      icon: Users,
    },
    {
      label: 'Available seats',
      value: String(summary?.availableSeats ?? '—'),
      icon: Armchair,
    },
  ]

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                {label}
              </p>

              <Icon className="h-4 w-4 text-brand-300" />
            </div>

            <p className="mt-3 text-2xl font-semibold text-zinc-50">
              {value}
            </p>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <h3 className="text-sm font-semibold text-zinc-100">
          Quick actions
        </h3>

        <p className="mt-1 text-xs text-zinc-500">
          Common owner tasks in one place.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <QuickAction
            icon={IndianRupee}
            label="Add expense"
            onClick={() => onNavigate('expenses')}
          />

          <QuickAction
            icon={LogIn}
            label="Check-in member"
            onClick={() => onNavigate('checkins')}
          />

          <QuickAction
            icon={Armchair}
            label="Manage seats"
            onClick={() => onNavigate('seats')}
          />

          <QuickAction
            icon={Activity}
            label="View activity"
            onClick={() => onNavigate('activity')}
          />
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Seat status
            </h3>

            <p className="mt-1 text-xs text-zinc-500">
              Current workspace allocation.
            </p>
          </div>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => onNavigate('seats')}
          >
            Manage
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {seats.slice(0, 24).map((seat) => (
            <span
              key={seat.id}
              className={`rounded-lg border px-3 py-2 text-xs ${
                seat.status === 'available'
                  ? 'border-brand-500/20 bg-brand-500/[0.06] text-brand-300'
                  : seat.status === 'maintenance'
                    ? 'border-rose-500/20 bg-rose-500/[0.05] text-rose-300'
                    : 'border-white/[0.08] bg-white/[0.03] text-zinc-400'
              }`}
            >
              {seat.seat_code}
            </span>
          ))}

          {!seats.length && (
            <p className="text-sm text-zinc-500">
              No seats added yet.
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}

function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof IndianRupee
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-left transition hover:border-white/[0.12] hover:bg-white/[0.04]"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-500/15 bg-brand-500/[0.06]">
        <Icon className="h-4 w-4 text-brand-300" />
      </span>

      <span className="text-sm font-medium text-zinc-200">
        {label}
      </span>
    </button>
  )
}

function Expenses({
  expenses,
  businessId,
  onRefresh,
}: {
  expenses: ops.ExpenseRow[]
  businessId: string
  onRefresh: () => Promise<void>
}) {
  const toast = useToast()

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('electricity')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [method, setMethod] =
    useState<PaymentMethod>('cash')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const total = expenses.reduce(
    (sum, expense) => sum + expense.amount,
    0,
  )

  async function save() {
    const value = Number(amount)

    if (!title.trim()) {
      toast.error('Enter an expense title.')
      return
    }

    if (!Number.isFinite(value) || value <= 0) {
      toast.error('Enter a valid amount.')
      return
    }

    setSaving(true)

    const result = await ops.createExpense({
      businessId,
      title,
      category,
      amount: value,
      expenseDate: date,
      paymentMethod: method,
      note,
    })

    setSaving(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    setTitle('')
    setAmount('')
    setNote('')
    setDate(today())

    toast.success('Expense added.')

    await onRefresh()
  }

  async function remove(id: string) {
    if (!window.confirm('Delete this expense?')) {
      return
    }

    const result = await ops.deleteExpense(
      businessId,
      id,
    )

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success('Expense deleted.')

    await onRefresh()
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Add expense
            </h3>

            <p className="mt-1 text-xs text-zinc-500">
              Keep business costs in the same system.
            </p>
          </div>

          <IndianRupee className="h-4 w-4 text-brand-300" />
        </div>

        <div className="mt-5 space-y-4">
          <Input
            label="Title"
            value={title}
            onChange={(event) =>
              setTitle(event.target.value)
            }
            placeholder="Electricity bill"
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Amount"
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(event) =>
                setAmount(event.target.value)
              }
            />

            <Input
              label="Date"
              type="date"
              value={date}
              onChange={(event) =>
                setDate(event.target.value)
              }
            />
          </div>

          <Select
            label="Category"
            value={category}
            onChange={(event) =>
              setCategory(event.target.value)
            }
          >
            <option value="electricity">
              Electricity
            </option>
            <option value="rent">Rent</option>
            <option value="internet">Internet</option>
            <option value="salary">Salary</option>
            <option value="cleaning">Cleaning</option>
            <option value="maintenance">
              Maintenance
            </option>
            <option value="stationery">
              Stationery
            </option>
            <option value="other">Other</option>
          </Select>

          <Select
            label="Payment method"
            value={method}
            onChange={(event) =>
              setMethod(
                event.target.value as PaymentMethod,
              )
            }
          >
            {PAYMENT_METHODS.map((paymentMethod) => (
              <option
                key={paymentMethod.value}
                value={paymentMethod.value}
              >
                {paymentMethod.label}
              </option>
            ))}
          </Select>

          <Textarea
            label="Note"
            value={note}
            onChange={(event) =>
              setNote(event.target.value)
            }
            placeholder="Optional note"
            rows={3}
          />

          <Button
            fullWidth
            loading={saving}
            loadingText="Saving…"
            onClick={() => void save()}
          >
            Add expense
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-white/[0.06] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Expense history
              </h3>

              <p className="mt-1 text-xs text-zinc-500">
                Total recorded: {money(total)}
              </p>
            </div>

            <ReceiptIndianRupee className="h-4 w-4 text-zinc-500" />
          </div>
        </div>

        {expenses.length ? (
          <div className="divide-y divide-white/[0.05]">
            {expenses.map((expense) => (
              <div
                key={expense.id}
                className="flex items-center justify-between gap-4 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-200">
                    {expense.title}
                  </p>

                  <p className="mt-1 text-xs text-zinc-600">
                    {expense.category} ·{' '}
                    {expense.expense_date} ·{' '}
                    {
                      PAYMENT_METHOD_LABELS[
                        expense.payment_method
                      ]
                    }
                  </p>

                  {expense.note && (
                    <p className="mt-1 truncate text-xs text-zinc-500">
                      {expense.note}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-semibold text-zinc-100">
                    {money(expense.amount)}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      void remove(expense.id)
                    }
                    className="rounded-lg p-2 text-zinc-600 hover:bg-rose-500/[0.06] hover:text-rose-300"
                    aria-label={`Delete ${expense.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={ReceiptIndianRupee}
            title="No expenses yet"
            description="Add rent, electricity, salary and other business costs here."
          />
        )}
      </Card>
    </div>
  )
}

function Checkins({
  checkins,
  members,
  businessId,
  onRefresh,
}: {
  checkins: ops.CheckinRow[]
  members: ops.OpsMember[]
  businessId: string
  onRefresh: () => Promise<void>
}) {
  const toast = useToast()

  const [memberId, setMemberId] = useState('')
  const [saving, setSaving] = useState(false)

  const openMemberIds = new Set(
    checkins
      .filter((checkin) => !checkin.checked_out_at)
      .map((checkin) => checkin.member_id),
  )

  const availableMembers = members.filter(
    (member) => !openMemberIds.has(member.id),
  )

  async function doCheckIn() {
    if (!memberId) {
      toast.error('Select a member.')
      return
    }

    setSaving(true)

    const result = await ops.checkIn(
      businessId,
      memberId,
    )

    setSaving(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    setMemberId('')

    toast.success('Member checked in.')

    await onRefresh()
  }

  async function doCheckOut(id: string) {
    const result = await ops.checkOut(
      businessId,
      id,
    )

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success('Member checked out.')

    await onRefresh()
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1">
            <Select
              label="Member"
              value={memberId}
              onChange={(event) =>
                setMemberId(event.target.value)
              }
            >
              <option value="">
                Select active member
              </option>

              {availableMembers.map((member) => (
                <option
                  key={member.id}
                  value={member.id}
                >
                  {member.name} · {member.member_code}
                </option>
              ))}
            </Select>
          </div>

          <Button
            loading={saving}
            loadingText="Checking in…"
            onClick={() => void doCheckIn()}
          >
            <LogIn className="h-4 w-4" />
            Check in
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-white/[0.06] p-5">
          <h3 className="text-sm font-semibold text-zinc-100">
            Recent attendance
          </h3>
        </div>

        {checkins.length ? (
          <div className="divide-y divide-white/[0.05]">
            {checkins.slice(0, 100).map((checkin) => (
              <div
                key={checkin.id}
                className="flex items-center justify-between gap-4 p-4"
              >
                <div>
                  <p className="text-sm font-medium text-zinc-200">
                    {checkin.member.name}
                  </p>

                  <p className="mt-1 text-xs text-zinc-600">
                    {checkin.member.member_code} · in{' '}
                    {new Date(
                      checkin.checked_in_at,
                    ).toLocaleString('en-IN')}
                  </p>
                </div>

                {checkin.checked_out_at ? (
                  <span className="text-xs text-zinc-600">
                    Out{' '}
                    {new Date(
                      checkin.checked_out_at,
                    ).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void doCheckOut(checkin.id)
                    }
                  >
                    <LogOut className="h-4 w-4" />
                    Check out
                  </Button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Clock3}
            title="No attendance yet"
            description="Check members in as they arrive."
          />
        )}
      </Card>
    </div>
  )
}

function Seats({
  seats,
  members,
  businessId,
  onRefresh,
}: {
  seats: ops.SeatRow[]
  members: ops.OpsMember[]
  businessId: string
  onRefresh: () => Promise<void>
}) {
  const toast = useToast()

  const [newSeat, setNewSeat] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  async function addSeat() {
    if (!newSeat.trim()) {
      toast.error('Enter a seat number/code.')
      return
    }

    const result = await ops.createSeat(
      businessId,
      newSeat,
    )

    if (result.error) {
      toast.error(result.error)
      return
    }

    setNewSeat('')

    toast.success('Seat added.')

    await onRefresh()
  }

  async function saveSeat(
    seat: ops.SeatRow,
    status: ops.SeatRow['status'],
    memberId: string | null,
  ) {
    setBusy(seat.id)

    const result = await ops.updateSeat({
      businessId,
      seatId: seat.id,
      status,
      memberId,
    })

    setBusy(null)

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success(
      `Seat ${seat.seat_code} updated.`,
    )

    await onRefresh()
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex flex-wrap gap-3">
          <Input
            label="New seat code"
            value={newSeat}
            onChange={(event) =>
              setNewSeat(event.target.value)
            }
            placeholder="A-01"
          />

          <div className="flex items-end">
            <Button
              onClick={() => void addSeat()}
            >
              <Plus className="h-4 w-4" />
              Add seat
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {seats.map((seat) => (
          <Card
            key={seat.id}
            className="p-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-semibold text-zinc-100">
                  {seat.seat_code}
                </p>

                <p className="mt-1 text-xs text-zinc-600">
                  {seat.status}
                </p>
              </div>

              <Armchair className="h-5 w-5 text-brand-300" />
            </div>

            <div className="mt-4 space-y-3">
              <Select
                label="Status"
                value={seat.status}
                onChange={(event) =>
                  void saveSeat(
                    seat,
                    event.target.value as ops.SeatRow['status'],
                    seat.member_id,
                  )
                }
              >
                <option value="available">
                  Available
                </option>
                <option value="occupied">
                  Occupied
                </option>
                <option value="reserved">
                  Reserved
                </option>
                <option value="maintenance">
                  Maintenance
                </option>
              </Select>

              <Select
                label="Member"
                value={seat.member_id ?? ''}
                onChange={(event) =>
                  void saveSeat(
                    seat,
                    event.target.value
                      ? 'occupied'
                      : 'available',
                    event.target.value || null,
                  )
                }
              >
                <option value="">
                  No member
                </option>

                {members.map((member) => (
                  <option
                    key={member.id}
                    value={member.id}
                  >
                    {member.name} · {member.member_code}
                  </option>
                ))}
              </Select>

              <Button
                size="sm"
                variant="secondary"
                disabled={busy === seat.id}
                onClick={() =>
                  void saveSeat(
                    seat,
                    seat.status === 'available'
                      ? 'maintenance'
                      : 'available',
                    null,
                  )
                }
              >
                {busy === seat.id
                  ? 'Saving…'
                  : seat.status === 'available'
                    ? 'Mark maintenance'
                    : 'Make available'}
              </Button>
            </div>
          </Card>
        ))}

        {!seats.length && (
          <div className="sm:col-span-2 lg:col-span-3">
            <Card>
              <EmptyState
                icon={Armchair}
                title="No seats added"
                description="Add your first seat to start assigning members."
              />
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}

function ActivityLog({
  rows,
  loading,
}: {
  rows: ops.ActivityRow[]
  loading: boolean
}) {
  return (
    <Card className="overflow-hidden">
      {loading ? (
        <div className="p-6 text-sm text-zinc-500">
          Loading activity…
        </div>
      ) : rows.length ? (
        <div className="divide-y divide-white/[0.05]">
          {rows.map((row) => (
            <div
              key={row.id}
              className="flex gap-4 p-4"
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03]">
                <Activity className="h-4 w-4 text-zinc-500" />
              </div>

              <div className="min-w-0">
                <p className="text-sm text-zinc-200">
                  {row.description}
                </p>

                <p className="mt-1 text-xs text-zinc-600">
                  {row.action} · {row.entity_type} ·{' '}
                  {new Date(
                    row.created_at,
                  ).toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Activity}
          title="No activity yet"
          description="Important operations will appear here."
        />
      )}
    </Card>
  )
}