import { AlertTriangle, Bell, Wallet, type LucideIcon } from 'lucide-react'
import { cn } from '../../lib/utils'

/**
 * Presentational mapping for the EXISTING backend notification types.
 * Types are free text in the DB (no enum/check) — nothing here writes back.
 * Verified generator emits 'payment_due' and 'expired'; unknown future types
 * fall back to a neutral system style with a prettified label.
 */

export interface NotificationKindMeta {
  label: string
  Icon: LucideIcon
  icon: string
  well: string
  tone: 'amber' | 'rose' | 'neutral'
}

const KNOWN: Record<string, NotificationKindMeta> = {
  payment_due: {
    label: 'Payment due',
    Icon: Wallet,
    icon: 'text-amber-200/90',
    well: 'border-amber-400/15 bg-amber-400/[0.07]',
    tone: 'amber',
  },
  expired: {
    label: 'Expired',
    Icon: AlertTriangle,
    icon: 'text-rose-300/90',
    well: 'border-rose-500/15 bg-rose-500/[0.07]',
    tone: 'rose',
  },
}

const SYSTEM: NotificationKindMeta = {
  label: 'System',
  Icon: Bell,
  icon: 'text-zinc-400',
  well: 'border-white/[0.06] bg-white/[0.03]',
  tone: 'neutral',
}

export function notificationKindMeta(type: string): NotificationKindMeta {
  return KNOWN[type] ?? { ...SYSTEM, label: prettifyType(type) }
}

function prettifyType(type: string): string {
  const words = type.replace(/[_-]+/g, ' ').trim()
  return words.length === 0 ? 'System' : words.charAt(0).toUpperCase() + words.slice(1)
}

/** Small coloured dot used as the unread indicator (matches kind tone). */
export function UnreadDot({ tone, className }: { tone: NotificationKindMeta['tone']; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block h-1.5 w-1.5 shrink-0 rounded-full',
        tone === 'rose' ? 'bg-rose-400' : tone === 'amber' ? 'bg-amber-300' : 'bg-brand-400',
        className,
      )}
    />
  )
}
