import { NavLink } from 'react-router-dom'
import { cn } from '../lib/utils'
import { MOBILE_NAV_ITEMS } from './nav'

/** Fixed bottom navigation on mobile — real mobile pattern, not a shrunk sidebar. */
export function BottomNav() {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.07] bg-ink-900/95 backdrop-blur-md lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid grid-cols-5">
        {MOBILE_NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors duration-150',
                'focus:outline-none focus-visible:bg-white/[0.05]',
                isActive ? 'text-brand-400' : 'text-zinc-500 hover:text-zinc-300',
              )
            }
          >
            <Icon className="h-5 w-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
