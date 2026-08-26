import { useCallback, useEffect, useState } from 'react'
import { Clock3, Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge, Card, EmptyState } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/Modal'
import { Skeleton } from '../../components/ui/Skeleton'
import { PlanFormModal } from '../../components/plans/PlanFormModal'
import { useToast } from '../../context/ToastContext'
import * as plansService from '../../services/plans.service'
import { formatMoney } from '../../lib/memberStatus'
import { formatDuration, formatTimestamp } from '../../lib/dates'
import { cn } from '../../lib/utils'
import type { Plan } from '../../types'

function PlanCard({
  plan,
  onEdit,
  onDeactivate,
}: {
  plan: Plan
  onEdit: () => void
  onDeactivate: () => void
}) {
  return (
    <Card
      className={cn(
        'relative flex flex-col p-5 transition-colors duration-150',
        plan.is_active ? 'hover:border-white/[0.12]' : 'opacity-60',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold text-zinc-50">{plan.name}</h3>
          <p className="mt-0.5 text-[12px] text-zinc-600">
            Created {formatTimestamp(plan.created_at)}
          </p>
        </div>
        {plan.is_active ? <Badge tone="brand">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
      </div>

      <div className="mt-5 flex items-end justify-between gap-3">
        <div>
          <p className="text-2xl font-semibold tracking-tight text-zinc-50">
            {formatMoney(plan.price)}
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 text-[12.5px] text-zinc-500">
            <Clock3 className="h-3.5 w-3.5" aria-hidden />
            {formatDuration(plan.duration_months)}
          </p>
        </div>
      </div>

      <div className="mt-5 flex gap-2 border-t border-white/[0.06] pt-4">
        <Button variant="secondary" size="sm" onClick={onEdit} className="flex-1">
          <Pencil className="h-3.5 w-3.5" aria-hidden />
          Edit
        </Button>
        {plan.is_active && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onDeactivate}
            className="text-rose-300/90 hover:bg-rose-500/[0.08] hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Deactivate
          </Button>
        )}
      </div>
    </Card>
  )
}

function PlansSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-white/[0.06] bg-ink-900 p-5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="mt-2 h-3 w-20" />
          <Skeleton className="mt-6 h-7 w-24" />
          <Skeleton className="mt-5 h-8 w-full" />
        </div>
      ))}
    </div>
  )
}

export function PlansPage() {
  const toast = useToast()
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null)
  const [deactivatingPlan, setDeactivatingPlan] = useState<Plan | null>(null)
  const [deactivating, setDeactivating] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    const result = await plansService.listPlans()
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to load plans. Please try again.')
      setPlans([])
    } else {
      setPlans(result.data)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const activePlans = (plans ?? []).filter((p) => p.is_active)
  const inactivePlans = (plans ?? []).filter((p) => !p.is_active)

  async function onDeactivate() {
    if (!deactivatingPlan) return
    setDeactivating(true)
    const err = await plansService.deactivatePlan(deactivatingPlan.id)
    setDeactivating(false)
    setDeactivatingPlan(null)
    if (err) {
      toast.error(err)
      return
    }
    toast.success('Plan deactivated. Existing memberships are unchanged.')
    void load()
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Plans</h2>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[12px] font-medium text-zinc-400">
            {plans === null ? '…' : activePlans.length} active
          </span>
        </div>
        <Button
          onClick={() => {
            setEditingPlan(null)
            setFormOpen(true)
          }}
        >
          <Plus className="h-4 w-4" aria-hidden />
          Add Plan
        </Button>
      </div>

      {error && (
        <Card className="p-5 text-sm text-rose-300" role="alert">
          {error}
        </Card>
      )}

      {/* Loading */}
      {plans === null && !error && <PlansSkeleton />}

      {/* Empty */}
      {plans !== null && plans.length === 0 && !error && (
        <Card>
          <EmptyState
            icon={Layers}
            title="No plans yet"
            description="Create your first membership plan — a duration and a price. Members pick a plan when they join or renew."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditingPlan(null)
                  setFormOpen(true)
                }}
              >
                <Plus className="h-4 w-4" aria-hidden />
                Create your first plan
              </Button>
            }
          />
        </Card>
      )}

      {/* Active plans */}
      {activePlans.length > 0 && (
        <section aria-label="Active plans">
          <h3 className="mb-3 text-sm font-semibold text-zinc-200">Active plans</h3>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {activePlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                onEdit={() => {
                  setEditingPlan(plan)
                  setFormOpen(true)
                }}
                onDeactivate={() => setDeactivatingPlan(plan)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Inactive plans */}
      {inactivePlans.length > 0 && (
        <section aria-label="Inactive plans">
          <h3 className="mb-3 text-sm font-semibold text-zinc-500">
            Inactive <span className="font-normal text-zinc-600">· kept for history</span>
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {inactivePlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                onEdit={() => {
                  setEditingPlan(plan)
                  setFormOpen(true)
                }}
                onDeactivate={() => undefined}
              />
            ))}
          </div>
        </section>
      )}

      {/* Create / edit */}
      <PlanFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        plan={editingPlan}
        onSaved={() => {
          setFormOpen(false)
          setEditingPlan(null)
          void load()
        }}
      />

      {/* Deactivate confirmation */}
      <ConfirmDialog
        open={deactivatingPlan !== null}
        onCancel={() => setDeactivatingPlan(null)}
        onConfirm={() => void onDeactivate()}
        title="Deactivate this plan?"
        confirmLabel="Deactivate"
        loading={deactivating}
        loadingLabel="Deactivating…"
        body={
          deactivatingPlan && (
            <>
              Deactivate <span className="font-semibold text-zinc-200">{deactivatingPlan.name}</span>?
              <span className="mt-2 block">
                The plan is hidden from new memberships. Existing memberships keep their dates and
                fees, and all payment history stays exactly as it is — nothing is deleted.
              </span>
            </>
          )
        }
      />
    </div>
  )
}
