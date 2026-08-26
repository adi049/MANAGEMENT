import { cn } from '../../lib/utils'
import { APP_NAME } from '../../lib/constants'

/** Brand mark — emerald monogram tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-8 w-8', className)} aria-hidden>
      <defs>
        <linearGradient id="mos-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="7" fill="url(#mos-g)" />
      <path
        d="M8 22V11l4.5 6L16 11l4.5 6V22"
        fill="none"
        stroke="#041912"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Logo({
  className,
  withName = true,
}: {
  className?: string
  withName?: boolean
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {withName && (
        <span className="text-[15px] font-semibold tracking-tight text-zinc-50">
          {APP_NAME}
        </span>
      )}
    </span>
  )
}
