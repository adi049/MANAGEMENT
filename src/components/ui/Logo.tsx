import { cn } from '../../lib/utils'
import { APP_NAME } from '../../lib/constants'

/** Brand mark — lunar crescent tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-8 w-8', className)} aria-hidden>
      <defs>
        <linearGradient id="luna-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f5f0e6" />
          <stop offset="100%" stopColor="#b7aa95" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="#111116" stroke="rgba(245,240,230,0.22)" />
      <path d="M20.7 7.3a10.1 10.1 0 1 0 3.8 17.2A9 9 0 0 1 20.7 7.3Z" fill="url(#luna-g)" />
      <circle cx="10.3" cy="10.1" r="0.9" fill="#f5f0e6" opacity="0.65" />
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
