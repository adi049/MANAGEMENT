import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Logo } from '../../components/ui/Logo'

export function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-ink-950 px-4 text-center">
      <Logo />
      <p className="mt-12 text-sm font-semibold uppercase tracking-[0.3em] text-brand-400">404</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-50">
        This page doesn't exist
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500">
        The link may be broken, or the page may have moved. Let's get you back on track.
      </p>
      <Link
        to="/dashboard"
        className="mt-8 inline-flex items-center gap-2 rounded-lg bg-brand-500 px-5 py-2.5 text-sm font-semibold text-[#04150F] transition-colors duration-150 hover:bg-brand-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950"
      >
        <Compass className="h-4 w-4" aria-hidden />
        Back to dashboard
      </Link>
    </div>
  )
}
