import { Outlet } from 'react-router-dom'
import { BellRing, CreditCard, Users } from 'lucide-react'
import { Logo } from '../../components/ui/Logo'
import { env } from '../../lib/config'

const HIGHLIGHTS = [
  { icon: Users, title: 'Members & plans', body: 'One clean home for every membership, plan and status.' },
  { icon: CreditCard, title: 'Payments & renewals', body: 'Track collections, dues and renewals without spreadsheets.' },
  { icon: BellRing, title: 'Expiry intelligence', body: 'Know what needs attention before revenue walks out the door.' },
]

/**
 * Premium split-screen shell for all guest (auth) routes.
 */
export function AuthLayout() {
  return (
    <div className="flex min-h-dvh bg-ink-950">
      {/* Brand panel (desktop) */}
      <aside className="luna-auth-visual relative hidden w-[46%] overflow-hidden border-r border-white/[0.06] bg-ink-900 lg:flex lg:flex-col">
        {/* Subtle depth — quiet glows, not neon */}
        <div aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-500/[0.07] blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 right-0 h-80 w-80 rounded-full bg-gold-400/[0.05] blur-3xl" />

        <div className="relative flex h-full flex-col p-10 xl:p-14">
          <Logo />
          <div className="flex flex-1 flex-col justify-center">
            <h1 className="max-w-md text-3xl font-semibold leading-tight tracking-tight text-zinc-50">
              Run your membership business with{' '}
              <span className="text-brand-300">total clarity</span>.
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-zinc-400">
              LUNA MANAGEMENT is the operating system for libraries, gyms, academies, clubs,
              coworking spaces and every membership-based business.
            </p>
            <ul className="mt-10 space-y-5">
              {HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex items-start gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand-500/20 bg-brand-500/[0.08]">
                    <Icon className="h-[18px] w-[18px] text-brand-300" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-zinc-100">{title}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-zinc-500">{body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="relative text-[11px] font-medium uppercase tracking-[0.2em] text-zinc-600">
            Libraries · Gyms · Coaching · Academies · Clubs · Coworking
          </p>
        </div>
      </aside>

      {/* Form panel */}
      <div className="relative flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-500/40 to-transparent"
        />
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo />
          </div>
          {env.isPlaceholder && (
            <div
              role="note"
              className="mb-5 rounded-lg border border-gold-400/25 bg-gold-400/[0.07] px-4 py-3 text-[12.5px] leading-relaxed text-gold-300"
            >
              <span className="font-semibold">Preview configuration.</span> You are browsing with
              placeholder Supabase credentials — the interface is fully explorable, but sign-in
              needs your real <code className="text-gold-200">VITE_SUPABASE_URL</code> and{' '}
              <code className="text-gold-200">VITE_SUPABASE_ANON_KEY</code>.
            </div>
          )}
          <Outlet />
        </div>
      </div>
    </div>
  )
}
