import { LogoMark } from '../ui/Logo'

/**
 * Full-screen branded loader shown while auth/session state is resolving.
 * Calm, minimal — no spinning wheels.
 */
export function FullScreenLoader({ label = 'Preparing your workspace' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-ink-950"
    >
      <LogoMark className="h-11 w-11 drop-shadow-[0_0_24px_rgba(16,185,129,0.25)]" />
      <div className="h-0.5 w-44 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full w-1/3 rounded-full bg-brand-500 animate-indeterminate" />
      </div>
      <p className="text-xs tracking-wide text-zinc-600">{label}…</p>
    </div>
  )
}
