import { useSearchParams } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { Badge, Card, EmptyState } from '../../components/ui/Card'

/**
 * Honest placeholder for modules scheduled in later phases — navigation
 * stays coherent without pretending a feature exists.
 */
export function ModulePlaceholderPage({
  icon,
  title,
  phase,
  description,
  echoSearchQuery = false,
}: {
  icon: LucideIcon
  title: string
  phase: string
  description: string
  echoSearchQuery?: boolean
}) {
  const [params] = useSearchParams()
  const q = echoSearchQuery ? params.get('q')?.trim() : null

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
        <h2 className="text-sm font-semibold text-zinc-200">{title}</h2>
        <Badge tone="gold">{phase}</Badge>
      </div>
      {q && (
        <div className="border-b border-white/[0.06] bg-ink-850/60 px-5 py-3 text-[13px] text-zinc-400">
          Search for <span className="font-medium text-zinc-100">“{q}”</span> received — instant
          member search activates with this module.
        </div>
      )}
      <EmptyState icon={icon} title={`${title} is on the way`} description={description} />
    </Card>
  )
}
