import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import * as plansService from '../../services/plans.service'
import { cn } from '../../lib/utils'
import type { Plan } from '../../types'

/**
 * Add / Edit plan. Writes go through the existing secure RPCs
 * (create_plan / update_plan / deactivate_plan). Editing never touches
 * historical memberships — they carry their own fee + duration snapshots.
 */
export function PlanFormModal({
  open,
  onClose,
  plan, // null → create mode
  onSaved,
}: {
  open: boolean
  onClose: () => void
  plan: Plan | null
  onSaved: () => void
}) {
  const { business } = useAuth()
  const toast = useToast()
  const isEdit = plan !== null

  const [name, setName] = useState('')
  const [duration, setDuration] = useState('')
  const [price, setPrice] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(plan?.name ?? '')
    setDuration(plan ? String(plan.duration_months) : '')
    setPrice(plan ? String(plan.price) : '')
    setIsActive(plan?.is_active ?? true)
    setErrors({})
    setFormError(null)
  }, [open, plan])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!business || submitting) return

    const next: Record<string, string> = {}
    const trimmedName = name.trim()
    const durationValue = Number(duration)
    const priceValue = Number(price)

    if (!trimmedName) next.name = 'Plan name is required.'
    if (!duration.trim() || !Number.isInteger(durationValue) || durationValue <= 0) {
      next.duration = 'Duration must be a whole number greater than 0.'
    }
    if (!price.trim() || Number.isNaN(priceValue) || priceValue < 0) {
      next.price = 'Price must be zero or more.'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSubmitting(true)
    setFormError(null)

    if (isEdit && plan) {
      const updateError = await plansService.updatePlan({
        planId: plan.id,
        name: trimmedName,
        durationMonths: durationValue,
        price: priceValue,
      })
      if (updateError) {
        setSubmitting(false)
        setFormError(updateError)
        return
      }
      // Active toggle handled separately (deactivate via RPC, reactivate via RLS update)
      if (isActive !== plan.is_active) {
        const toggleError = isActive
          ? await plansService.reactivatePlan(plan.id)
          : await plansService.deactivatePlan(plan.id)
        if (toggleError) {
          setSubmitting(false)
          setFormError(`Plan updated, but the status change failed: ${toggleError}`)
          return
        }
      }
      toast.success('Plan updated.')
    } else {
      const result = await plansService.createPlan({
        businessId: business.id,
        name: trimmedName,
        durationMonths: durationValue,
        price: priceValue,
      })
      if (result.error) {
        setSubmitting(false)
        setFormError(result.error)
        return
      }
      toast.success('Plan created.')
    }

    setSubmitting(false)
    onSaved()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit plan' : 'Add plan'}
      description={
        isEdit
          ? 'Members on old terms keep them — history never changes.'
          : 'Plans define duration and price for new memberships.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="plan-form"
            loading={submitting}
            loadingText={isEdit ? 'Saving…' : 'Creating…'}
          >
            {isEdit ? 'Save changes' : 'Create plan'}
          </Button>
        </>
      }
    >
      <form id="plan-form" onSubmit={onSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3 text-[13px] text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {formError}
          </div>
        )}

        <Input
          label="Plan name"
          placeholder="e.g. 1 Month"
          value={name}
          error={errors.name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          required
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            type="number"
            label="Duration (months)"
            inputMode="numeric"
            min="1"
            step="1"
            placeholder="e.g. 1"
            value={duration}
            error={errors.duration}
            onChange={(e) => setDuration(e.target.value)}
            required
          />
          <Input
            type="number"
            label="Price"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="e.g. 500"
            value={price}
            error={errors.price}
            onChange={(e) => setPrice(e.target.value)}
            required
          />
        </div>

        {isEdit && (
          <>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive((s) => !s)}
              className="flex w-full items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-ink-850/60 px-4 py-3 text-left transition-colors duration-150 hover:border-white/[0.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              <span>
                <span className="block text-sm font-medium text-zinc-200">Active</span>
                <span className="mt-0.5 block text-[12px] text-zinc-500">
                  {isActive
                    ? 'New members can select this plan.'
                    : 'Hidden from new memberships; existing ones are unaffected.'}
                </span>
              </span>
              <span
                aria-hidden
                className={cn(
                  'relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200',
                  isActive ? 'bg-brand-500' : 'bg-ink-600',
                )}
              >
                <span
                  className={cn(
                    'absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-200',
                    isActive ? 'left-[22px]' : 'left-0.5',
                  )}
                />
              </span>
            </button>
            <p className="rounded-lg border border-white/[0.06] bg-ink-850/60 px-3.5 py-2.5 text-[12px] leading-relaxed text-zinc-500">
              Price and duration changes apply only to new memberships. Past memberships keep
              their original fee and dates.
            </p>
          </>
        )}
      </form>
    </Modal>
  )
}
