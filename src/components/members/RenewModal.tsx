import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input, Select } from '../ui/Input'
import { Skeleton } from '../ui/Skeleton'
import { useToast } from '../../context/ToastContext'
import { getActivePlans } from '../../services/plans.service'
import * as membersService from '../../services/members.service'
import { formatMoney } from '../../lib/memberStatus'
import { formatDate, formatDuration, todayISO, toISODate, parseISODate, daysFromToday } from '../../lib/dates'
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '../../lib/constants'
import type { ActivePlan, PaymentMethod, PaymentStatus } from '../../types'

/**
 * Renewal dialog. Date rules belong to the backend (renew_membership):
 *  - still-active membership chains from latest end_date + 1
 *  - expired membership restarts today
 * This modal only PREVIEWS that arithmetic; the RPC decides.
 */
export function RenewModal({
  open,
  onClose,
  memberId,
  latestEndDate,
  onRenewed,
}: {
  open: boolean
  onClose: () => void
  memberId: string
  /** Latest membership end_date across history (null = no memberships yet). */
  latestEndDate: string | null
  onRenewed: () => void
}) {
  const toast = useToast()

  const [plans, setPlans] = useState<ActivePlan[] | null>(null)
  const [planId, setPlanId] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [status, setStatus] = useState<PaymentStatus>('paid')
  const [notes, setNotes] = useState('')
  const [endPreview, setEndPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const hasMembership = latestEndDate !== null

  // Mirror of the backend rule, for display only.
  const newStartDate =
    latestEndDate && daysFromToday(latestEndDate) >= 0
      ? toISODate(new Date(parseISODate(latestEndDate).getTime() + 86_400_000))
      : todayISO()

  useEffect(() => {
    if (!open) return
    let alive = true
    setPlans(null)
    setPlanId('')
    setAmount('')
    setNotes('')
    setStatus('paid')
    setMethod('cash')
    setError(null)
    void getActivePlans().then((result) => {
      if (!alive) return
      if (result.error || !result.data || result.data.length === 0) {
        setError(result.error ?? 'No active plans available. Create a plan first.')
      } else {
        setPlans(result.data)
        setPlanId(result.data[0].plan_id)
        setAmount(String(result.data[0].price))
      }
    })
    return () => {
      alive = false
    }
  }, [open])

  const plan = plans?.find((p) => p.plan_id === planId) ?? null

  useEffect(() => {
    if (plan) setAmount(String(plan.price))
  }, [plan])

  useEffect(() => {
    let alive = true
    setEndPreview(null)
    if (!plan) return
    void membersService.previewEndDate(newStartDate, plan).then((iso) => {
      if (alive) setEndPreview(iso)
    })
    return () => {
      alive = false
    }
  }, [plan, newStartDate])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!plan || submitting) return
    const value = Number(amount)
    if (amount.trim() === '' || Number.isNaN(value) || value < 0) {
      setError('Enter a valid payment amount.')
      return
    }

    setSubmitting(true)
    const result = await membersService.renewMembership({
      memberId,
      planId: plan.plan_id,
      amount: value,
      method,
      status,
      notes: notes.trim() || null,
    })
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }
    toast.success(hasMembership ? 'Membership renewed successfully.' : 'Membership created successfully.')
    onRenewed()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={hasMembership ? 'Renew membership' : 'Add membership'}
      description={hasMembership ? 'Remaining paid days are never wasted.' : 'This member has no membership yet.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="renew-membership-form"
            loading={submitting}
            loadingText="Renewing…"
            disabled={!plan || plans === null}
          >
            {hasMembership ? 'Renew membership' : 'Create membership'}
          </Button>
        </>
      }
    >
      {plans === null && !error ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : error && plans === null ? (
        <p role="alert" className="text-sm text-rose-300">{error}</p>
      ) : (
        <form id="renew-membership-form" onSubmit={onSubmit} className="space-y-4">
          <Select label="Plan" value={planId} onChange={(e) => setPlanId(e.target.value)} required>
            {(plans ?? []).map((p) => (
              <option key={p.plan_id} value={p.plan_id}>
                {p.name} — {formatDuration(p.duration_months)} · {formatMoney(p.price)}
              </option>
            ))}
          </Select>

          <dl className="space-y-2.5 rounded-xl border border-white/[0.06] bg-ink-850/70 p-4 text-[13px]">
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">Current expiry</dt>
              <dd className="font-medium text-zinc-200">
                {latestEndDate ? formatDate(latestEndDate) : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">New start date</dt>
              <dd className="font-medium text-zinc-200">{formatDate(newStartDate)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">New expiry</dt>
              <dd className="font-medium text-brand-300">{endPreview ? formatDate(endPreview) : '…'}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-white/[0.06] pt-2.5">
              <dt className="text-zinc-500">Plan price</dt>
              <dd className="font-medium text-zinc-200">{plan ? formatMoney(plan.price) : '—'}</dd>
            </div>
          </dl>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              label="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={status === 'pending'}
              required={status !== 'pending'}
            />
            <Select label="Method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as PaymentStatus)}>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>

          <Input
            label="Notes"
            placeholder="Optional"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {error && (
            <p role="alert" className="text-[13px] text-rose-400">{error}</p>
          )}
        </form>
      )}
    </Modal>
  )
}
