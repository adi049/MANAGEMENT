import type { HTMLAttributes, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../../lib/utils'

/** Base dark surface used across the app. */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'luna-glass rounded-xl border border-white/[0.06] bg-ink-900 shadow-panel',
        className,
      )}
      {...rest}
    />
  )
}

type BadgeTone = 'neutral' | 'brand' | 'amber' | 'rose' | 'gold'

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'border-white/10 bg-white/[0.04] text-zinc-400',
  brand: 'border-brand-500/25 bg-brand-500/10 text-brand-300',
  amber: 'border-amber-400/20 bg-amber-400/[0.08] text-amber-200/90',
  rose: 'border-rose-500/25 bg-rose-500/[0.09] text-rose-300/90',
  gold: 'border-gold-400/25 bg-gold-400/10 text-gold-300',
}

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-wide',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Consistent empty-state block — never leave a surface blank. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'px-6 py-8' : 'px-6 py-14',
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.06] bg-ink-800">
        <Icon className="h-5 w-5 text-zinc-500" aria-hidden />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-zinc-200">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-500">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
