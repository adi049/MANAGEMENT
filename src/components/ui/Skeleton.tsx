import { cn } from '../../lib/utils'

/** Shimmer placeholder block for loading surfaces. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skeleton rounded-md', className)} />
}

/** Directory table placeholder rows. */
export function MembersTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="border-t border-white/[0.05]">
          <td className="py-3.5 pl-5 pr-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-36" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          </td>
          <td className="px-3 py-3.5"><Skeleton className="h-3.5 w-28" /></td>
          <td className="px-3 py-3.5"><Skeleton className="h-3.5 w-20" /></td>
          <td className="px-3 py-3.5"><Skeleton className="h-3.5 w-20" /></td>
          <td className="px-3 py-3.5"><Skeleton className="h-5 w-16 rounded-full" /></td>
          <td className="px-3 py-3.5"><Skeleton className="h-5 w-14 rounded-full" /></td>
          <td className="py-3.5 pl-3 pr-5"><Skeleton className="ml-auto h-4 w-4" /></td>
        </tr>
      ))}
    </>
  )
}

/** Mobile card placeholders. */
export function MemberCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl border border-white/[0.06] bg-ink-900 p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <div className="mt-4 flex gap-2">
            <Skeleton className="h-3.5 w-32" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Member profile placeholder. */
export function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-white/[0.06] bg-ink-900 p-6">
        <div className="flex items-center gap-5">
          <Skeleton className="h-20 w-20 rounded-2xl" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        </div>
      </div>
      <div className="rounded-xl border border-white/[0.06] bg-ink-900 p-6">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="mt-4 h-2 w-full rounded-full" />
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}
