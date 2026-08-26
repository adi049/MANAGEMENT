import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input, Select } from '../ui/Input'
import { useToast } from '../../context/ToastContext'
import { createExternalPayment } from '../../services/members.service'
import { formatMoney } from '../../lib/memberStatus'
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '../../lib/constants'
import type { PaymentMethod, PaymentStatus } from '../../types'
import type { ReportMember, ReportMembership } from '../../services/reports.service'

export function RecordExternalPaymentModal({
  open,
  onClose,
  members,
  memberships,
  onAdded,
}: {
  open: boolean
  onClose: () => void
  members: ReportMember[]
  memberships: ReportMembership[]
  onAdded: () => void
}) {
  const toast = useToast()
  const [memberId, setMemberId] = useState('')
  const [membershipId, setMembershipId] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [status, setStatus] = useState<PaymentStatus>('paid')
  const [paymentDate, setPaymentDate] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const memberMemberships = useMemo(
    () => memberships.filter((m) => m.member_id === memberId),
    [memberships, memberId],
  )

  const selectedMembership = memberMemberships.find((m) => m.id === membershipId) ?? null

  useEffect(() => {
    if (!open) return
    setMemberId('')
    setMembershipId('')
    setAmount('')
    setMethod('cash')
    setStatus('paid')
    setPaymentDate(new Date().toISOString().slice(0, 10))
    setNotes('')
    setError(null)
  }, [open])

  useEffect(() => {
    if (!memberMemberships.some((m) => m.id === membershipId)) setMembershipId(memberMemberships[0]?.id ?? '')
  }, [memberMemberships, membershipId])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitting) return
    const value = Number(amount)
    if (!memberId) return setError('Select a member.')
    if (!membershipId) return setError('Select a membership.')
    if (!Number.isFinite(value) || value <= 0) return setError('Enter a valid amount greater than zero.')

    setSubmitting(true)
    const result = await createExternalPayment({
      memberId,
      membershipId,
      amount: value,
      method,
      status,
      paymentDate,
      notes: notes.trim() || null,
    })
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }
    toast.success('External payment recorded.')
    onAdded()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record external payment"
      description="Owner-only entry for cash, UPI, bank/card or other payments made outside the system."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" form="external-payment-form" loading={submitting} loadingText="Recording…">Record payment</Button>
        </>
      }
    >
      <form id="external-payment-form" onSubmit={onSubmit} className="space-y-4">
        <Select label="Member" value={memberId} onChange={(e) => setMemberId(e.target.value)} required>
          <option value="">Select member</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.name} · {m.member_code}</option>
          ))}
        </Select>

        <Select label="Membership" value={membershipId} onChange={(e) => setMembershipId(e.target.value)} disabled={!memberId} required>
          <option value="">Select membership</option>
          {memberMemberships.map((m) => (
            <option key={m.id} value={m.id}>
              {m.plan?.name ?? 'Membership'} · {formatMoney(Number(m.fee_amount))} · {m.start_date} to {m.end_date}
            </option>
          ))}
        </Select>

        {selectedMembership && (
          <div className="rounded-xl border border-white/[0.06] bg-ink-850/70 p-3 text-xs text-zinc-500">
            Membership fee: <span className="font-semibold text-zinc-200">{formatMoney(Number(selectedMembership.fee_amount))}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input type="number" inputMode="decimal" min="0" step="any" label="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <Input type="date" label="Payment date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required />
          <Select label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Select>
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as PaymentStatus)}>
            {PAYMENT_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
        </div>

        <Input label="Owner note" placeholder="e.g. ₹1,000 cash received at reception" value={notes} onChange={(e) => setNotes(e.target.value)} />

        {error && <p role="alert" className="text-[13px] text-rose-400">{error}</p>}
      </form>
    </Modal>
  )
}
