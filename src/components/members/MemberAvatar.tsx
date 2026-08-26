import { useEffect, useState } from 'react'
import { cn, initialsOf } from '../../lib/utils'
import { getPhotoUrl, peekPhotoUrl } from '../../services/photos.service'

const SIZES = {
  sm: 'h-9 w-9 rounded-lg text-[11px]',
  md: 'h-11 w-11 rounded-xl text-xs',
  lg: 'h-14 w-14 rounded-xl text-sm',
  xl: 'h-20 w-20 rounded-2xl text-lg',
} as const

/**
 * Member photo from the PRIVATE member-photos bucket via short-lived signed
 * URLs (never public). Falls back to initials when no photo exists.
 */
export function MemberAvatar({
  path,
  name,
  size = 'md',
  className,
}: {
  /** Storage object path (members.photo_url), '' when cleared. */
  path: string | null | undefined
  name: string
  size?: keyof typeof SIZES
  className?: string
}) {
  const normalized = path ? path : null
  const [url, setUrl] = useState<string | null>(normalized ? peekPhotoUrl(normalized) : null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    setFailed(false)
    if (!normalized) {
      setUrl(null)
      return
    }
    const peeked = peekPhotoUrl(normalized)
    if (peeked) {
      setUrl(peeked)
      return
    }
    setUrl(null)
    void getPhotoUrl(normalized).then((signed) => {
      if (alive) setUrl(signed)
    })
    return () => {
      alive = false
    }
  }, [normalized])

  const base = cn(
    'relative flex shrink-0 items-center justify-center overflow-hidden border border-white/[0.08] bg-ink-700 font-semibold text-zinc-400',
    SIZES[size],
    className,
  )

  if (!normalized || failed || !url) {
    return (
      <div className={base} aria-hidden={!normalized}>
        {!normalized ? initialsOf(name) : <span className="h-1/3 w-1/3 animate-pulse rounded-full bg-white/[0.06]" />}
        {!normalized && <span className="sr-only">{name}</span>}
      </div>
    )
  }

  return (
    <div className={base}>
      <img
        src={url}
        alt={`Photo of ${name}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  )
}
