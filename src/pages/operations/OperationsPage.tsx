import { useCallback, useEffect, useState } from 'react'
import {
  IndianRupee,
  ReceiptIndianRupee,
  RefreshCw,
  Trash2,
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
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    if (!businessId) return

    setRefreshing(true)

    const [summaryResult, expensesResult] =
      await Promise.all([
        ops.getOperationSummary(businessId),
        ops.listExpenses(businessId),
      ])

    if (summaryResult.data) {
      setSummary(summaryResult.data)
    }

    if (expensesResult.data) {
      setExpenses(expensesResult.data)
    }

    setRefreshing(false)
  }, [businessId])

  useEffect(() => {
    void load()
  }, [load])

  if (!businessId) {
    return null
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
            My Expenses
          </h2>

          <p className="mt-1 text-sm text-zinc-500">
            Track and manage your business expenses in one place.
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
    </div>
  )
}

function Overview({
  summary,
  onNavigate,
}: {
  summary: ops.OperationSummary | null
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
  ]

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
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

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <QuickAction
            icon={IndianRupee}
            label="Add expense"
            onClick={() => onNavigate('expenses')}
          />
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