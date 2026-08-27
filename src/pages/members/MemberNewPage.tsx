import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Layers } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, EmptyState } from '../../components/ui/Card'
import { Input, Select } from '../../components/ui/Input'
import { PhotoPicker, type PhotoSelection } from '../../components/members/PhotoPicker'
import { Skeleton } from '../../components/ui/Skeleton'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { getActivePlans } from '../../services/plans.service'
import { removeMemberPhoto, uploadMemberPhoto } from '../../services/photos.service'
import * as membersService from '../../services/members.service'
import { formatMoney } from '../../lib/memberStatus'
import { formatDate, formatDuration, todayISO } from '../../lib/dates'
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '../../lib/constants'
import * as v from '../../lib/validators'
import type { ActivePlan, PaymentMethod, PaymentStatus } from '../../types'

/**
 * Add Member wizard: person → membership → first payment (+ optional photo).
 *
 * Writes go through the existing secure RPCs in order:
 *   create_member → create_membership → create_payment? → (photo upload) → update_member
 * The backend calculates the end date and snapshots the plan fee — the
 * preview here is display-only.
 */
export function MemberNewPage() {
  const { business } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  // Personal details
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [governmentId, setGovernmentId] = useState('')
  const [photo, setPhoto] = useState<PhotoSelection>({ photo: null, removed: false })

  // Membership details
  const [startDate, setStartDate] = useState(todayISO())
  const [planId, setPlanId] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid')
  const [notes, setNotes] = useState('')

  // Plans + derived preview
  const [plans, setPlans] = useState<ActivePlan[] | null>(null)
  const [plansError, setPlansError] = useState<string | null>(null)
  const [endPreview, setEndPreview] = useState<string | null>(null)

  const selectedPlan = useMemo(
    () => plans?.find((p) => p.plan_id === planId) ?? null,
    [plans, planId],
  )

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitLabel, setSubmitLabel] = useState('Saving member…')

  useEffect(() => {
    let alive = true
    void getActivePlans().then((result) => {
      if (!alive) return
      if (result.error) setPlansError(result.error)
      else setPlans(result.data)
    })
    return () => {
      alive = false
    }
  }, [])

  // Keep the payment amount aligned with the selected plan's price.
  useEffect(() => {
    if (selectedPlan) setPaymentAmount(String(selectedPlan.price))
  }, [selectedPlan])

  // Display-only end-date preview (the backend recalculates on write).
  useEffect(() => {
    let alive = true
    setEndPreview(null)
    if (!selectedPlan || !startDate) return
    void membersService.previewEndDate(startDate, selectedPlan).then((iso) => {
      if (alive) setEndPreview(iso)
    })
    return () => {
      alive = false
    }
  }, [selectedPlan, startDate])

  const amount = Number(paymentAmount)
  const amountInvalid =
    paymentStatus !== 'pending' &&
    (paymentAmount.trim() === '' || Number.isNaN(amount) || amount <= 0)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!business || submitting) return // hard guard against duplicate submissions

    const nextErrors: Record<string, string> = {}
    const nameErr = v.required(name)
    if (nameErr) nextErrors.name = 'Full name is required.'
    const phoneErr = v.phone(phone)
    if (phoneErr) nextErrors.phone = phoneErr
    if (!planId) nextErrors.plan = 'Select a membership plan.'
    if (!startDate) nextErrors.startDate = 'Starting date is required.'
    if (amountInvalid) nextErrors.amount = 'Enter a valid amount (greater than zero).'
    if (governmentId.trim().length > 0 && governmentId.trim().length < 4) {
      nextErrors.governmentId = 'Enter a valid ID number.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)

    // 1 — create the member (backend validates business ownership + assigns MEM-ID)
    setSubmitLabel('Saving member…')
    const created = await membersService.createMember({
      businessId: business.id,
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim() || null,
      governmentId: governmentId.trim() || null,
      photoPath: null, // photo uploads after the member id exists
    })
    if (created.error || !created.data) {
      setSubmitting(false)
      toast.error(created.error ?? 'Unable to save member. Please try again.')
      return
    }
    const memberId = created.data

    // 2 — create the membership (backend computes the end date + fee snapshot)
    setSubmitLabel('Creating membership…')
    const mship = await membersService.createMembership({
      memberId,
      planId,
      startDate,
    })
    if (mship.error || !mship.data) {
      setSubmitting(false)
      toast.error(
        'Member added, but the membership could not be created. Open the member profile to add it.',
      )
      navigate(`/members/${memberId}`)
      return
    }
    const membershipId = mship.data

    // 3 — record the first payment (a fully "pending" membership intentionally
    //     has no payment row: dues derive from fee minus collected payments)
    if (paymentStatus !== 'pending') {
      setSubmitLabel('Recording payment…')
      const pay = await membersService.createPayment({
        memberId,
        membershipId,
        amount,
        method: paymentMethod,
        status: paymentStatus,
        notes: notes.trim() || null,
      })
      if (pay.error) {
        toast.error('Membership created, but the payment could not be recorded. Add it from the member profile.')
      }
    }

    // 4 — upload the photo (if provided) and attach the path to the member
    if (photo.photo) {
      setSubmitLabel('Uploading photo…')
      const uploaded = await uploadMemberPhoto(business.id, memberId, photo.photo)
      if (uploaded.error || !uploaded.path) {
        toast.error('Member saved, but the photo could not be uploaded. Add it later from Edit Member.')
      } else {
        const photoError = await membersService.updateMember({
          memberId,
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim() || null,
          governmentId: governmentId.trim() || null,
          photoPath: uploaded.path,
        })
        if (photoError) {
          // Remove the orphaned storage object — the member row has no photo.
          void removeMemberPhoto(uploaded.path)
          toast.error('Photo upload succeeded but attaching it failed. Try again from Edit Member.')
        }
      }
    }

    setSubmitting(false)
    toast.success('Member added successfully.')
    navigate(`/members/${memberId}`)
  }

  // Plans are required for onboarding — surface a guided empty state.
  if (plans && plans.length === 0) {
    return (
      <Card className="mx-auto max-w-xl">
        <EmptyState
          icon={Layers}
          title="No active plans yet"
          description="Members need a membership plan (duration + fee). Create your first plan, then add members."
          action={
            <Link to="/plans">
              <Button size="sm">Go to Plans</Button>
            </Link>
          }
        />
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to="/members"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to members
      </Link>

      <h2 className="mt-4 text-xl font-semibold tracking-tight text-zinc-50">Add Member</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Creates the member, their membership and the first payment in one step.
      </p>

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-6">
        {/* Personal information */}
        <Card className="p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-zinc-200">Personal information</h3>
          <div className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                placeholder="e.g. Rahul Sharma"
                value={name}
                error={errors.name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                autoFocus
                required
              />
              <Input
                type="tel"
                label="Phone number"
                placeholder="+91 98765 43210"
                value={phone}
                error={errors.phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                required
              />
            </div>
            <Input
              label="Address"
              placeholder="Street, area, city (optional)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              autoComplete="street-address"
            />
            <Input
              label="Government ID / Aadhaar number"
              placeholder="Optional — stored securely, masked in lists"
              value={governmentId}
              error={errors.governmentId}
              onChange={(e) => setGovernmentId(e.target.value)}
              autoComplete="off"
            />
            <PhotoPicker
              memberName={name || 'New member'}
              value={photo}
              onChange={setPhoto}
              disabled={submitting}
            />
          </div>
        </Card>

        {/* Membership */}
        <Card className="p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-zinc-200">Membership</h3>
          <div className="mt-5 space-y-4">
            {plans === null && !plansError ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : plansError ? (
              <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3 text-[13px] text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {plansError}
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    type="date"
                    label="Starting date"
                    value={startDate}
                    error={errors.startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                  />
                  <Select
                    label="Plan"
                    value={planId}
                    error={errors.plan}
                    onChange={(e) => setPlanId(e.target.value)}
                    required
                  >
                    <option value="" disabled>
                      Select a plan…
                    </option>
                    {(plans ?? []).map((p) => (
                      <option key={p.plan_id} value={p.plan_id}>
                        {p.name} — {formatDuration(p.duration_months)} · {formatMoney(p.price)}
                      </option>
                    ))}
                  </Select>
                </div>

                {selectedPlan && (
                  <div className="grid gap-3 rounded-xl border border-white/[0.06] bg-ink-850/70 p-4 text-[13px] sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">Duration</p>
                      <p className="mt-1 font-medium text-zinc-200">
                        {formatDuration(selectedPlan.duration_months)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">Fee</p>
                      <p className="mt-1 font-medium text-zinc-200">{formatMoney(selectedPlan.price)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-600">Expires on</p>
                      <p className="mt-1 font-medium text-zinc-200">
                        {endPreview ? formatDate(endPreview) : '…'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-3">
                  <Input
                    type="number"
                    label="Payment amount"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={paymentAmount}
                    error={errors.amount}
                    hint={paymentStatus === 'pending' ? 'No payment recorded for Pending.' : undefined}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    disabled={paymentStatus === 'pending'}
                    required={paymentStatus !== 'pending'}
                  />
                  <Select
                    label="Payment method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                  <Select
                    label="Payment status"
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  >
                    {PAYMENT_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </div>

                <Input
                  label="Payment notes"
                  placeholder="Optional — e.g. receipt number"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </>
            )}
          </div>
        </Card>

        <div className="flex items-center justify-end gap-3 pb-2">
          <Button variant="secondary" onClick={() => navigate('/members')} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting} loadingText={submitLabel} disabled={plans === null}>
            Save Member
          </Button>
        </div>
      </form>
    </div>
  )
}
