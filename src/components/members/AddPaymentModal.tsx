import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input, Select } from '../ui/Input'
import { useToast } from '../../context/ToastContext'
import * as membersService from '../../services/members.service'
import { formatMoney } from '../../lib/memberStatus'
import { PAYMENT_METHODS, PAYMENT_STATUSES, PAYMENT_TYPES } from '../../lib/constants'
import type { PaymentMethod, PaymentStatus, PaymentType } from '../../types'

/**
 * Record an additional payment against the member's CURRENT membership
 * (e.g. clearing a pending/partial balance). Uses the existing
 * create_payment RPC, which validates the member↔membership pair.
 */
export function AddPaymentModal({
  open,
  onClose,
  memberId,
  membershipId,
  feeAmount,
  collected,
  onAdded,
}: {
  open: boolean
  onClose: () => void
  memberId: string
  membershipId: string
  feeAmount: number
  /** Sum already collected on this membership (paid + partial). */
  collected: number
  onAdded: () => void
}) {
  const toast = useToast()

  const remaining = Math.max(feeAmount - collected, 0)

  const [amount, setAmount] = useState('')
  const [type, setType] = useState<PaymentType>('online')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [status, setStatus] = useState<PaymentStatus>('paid')
  const [paymentDate, setPaymentDate] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(remaining > 0 ? String(remaining) : '')
    setType('online')
    setMethod('cash')
    setStatus('paid')
    setPaymentDate(new Date().toISOString().slice(0, 10))
    setNotes('')
    setError(null)
  }, [open, remaining])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitting) return
    const value = Number(amount)
    if (amount.trim() === '' || Number.isNaN(value) || value <= 0) {
      setError('Enter a valid amount (greater than zero).')
      return
    }

    setSubmitting(true)
    const result =
      type === 'external'
        ? await membersService.createExternalPayment({
            memberId,
            membershipId,
            amount: value,
            method,
            status,
            paymentDate,
            notes: notes.trim() || null,
          })
        : await membersService.createPayment({
            memberId,
            membershipId,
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
    toast.success('Payment recorded.')
    onAdded()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add payment"
      description="Recorded against the current membership."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="add-payment-form" loading={submitting} loadingText="Recording…">
            Record payment
          </Button>
        </>
      }
    >
      <form id="add-payment-form" onSubmit={onSubmit} className="space-y-4">
        <dl className="grid grid-cols-3 gap-3 rounded-xl border border-white/[0.06] bg-ink-850/70 p-4 text-center">
          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-600">Fee</dt>
            <dd className="mt-1 text-sm font-semibold text-zinc-100">{formatMoney(feeAmount)}</dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-600">Collected</dt>
            <dd className="mt-1 text-sm font-semibold text-brand-300">{formatMoney(collected)}</dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-zinc-600">Remaining</dt>
            <dd className="mt-1 text-sm font-semibold text-amber-200/90">{formatMoney(remaining)}</dd>
          </div>
        </dl>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Payment type" value={type} onChange={(e) => setType(e.target.value as PaymentType)}>
            {PAYMENT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            label="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
            required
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
          {type === 'external' && (
            <Input
              type="date"
              label="Payment date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              required
            />
          )}
        </div>

        <Input
          label={type === 'external' ? 'Owner note' : 'Notes'}
          placeholder={type === 'external' ? "Owner note — e.g. cash received at reception" : "Optional — e.g. receipt number"}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {error && (
          <p role="alert" className="text-[13px] text-rose-400">
            {error}
          </p>
        )}
      </form>
    </Modal>
  )
}
