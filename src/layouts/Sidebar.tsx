import { NavLink, useNavigate } from 'react-router-dom'
import { ChevronsLeft, ChevronsRight, LogOut, X } from 'lucide-react'
import { cn, initialsOf } from '../lib/utils'
import { BUSINESS_TYPE_LABELS } from '../lib/constants'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { NAV_ITEMS } from './nav'

function NavItems({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean
  onNavigate?: () => void
}) {
  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          title={collapsed ? label : undefined}
          className={({ isActive }) =>
            cn(
              'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
              'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
              isActive && 'bg-brand-500/10 text-brand-300',
              collapsed && 'justify-center px-0',
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <span
                  aria-hidden
                  className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-brand-400"
                />
              )}
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
              {!collapsed && <span className="truncate">{label}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

function BusinessBlock({ collapsed }: { collapsed: boolean }) {
  const { business } = useAuth()
  const name = business?.name ?? 'Your business'
  const type = business ? BUSINESS_TYPE_LABELS[business.business_type] : 'Workspace'

  return (
    <div
      className={cn(
        'flex items-center gap-3 border-b border-white/[0.06] px-4 py-4',
        collapsed && 'justify-center px-2',
      )}
    >
      <div
        aria-hidden
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-brand-500/25 bg-brand-500/10 text-sm font-semibold text-brand-300"
      >
        {initialsOf(name)}
      </div>
      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-100">{name}</p>
          <p className="truncate text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500">
            {type}
          </p>
        </div>
      )}
    </div>
  )
}

function UserBlock({
  collapsed,
  onToggleCollapse,
  onSignOut,
}: {
  collapsed: boolean
  onToggleCollapse?: () => void
  onSignOut: () => void
}) {
  const { user } = useAuth()
  const email = user?.email ?? ''

  return (
    <div className="border-t border-white/[0.06] p-3">
      <div className={cn('flex items-center gap-3', collapsed && 'justify-center')}>
        <div
          aria-hidden
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-ink-700 text-[11px] font-semibold text-zinc-300"
        >
          {initialsOf(email)}
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-zinc-200">{email}</p>
            <p className="text-[11px] text-zinc-600">Owner</p>
          </div>
        )}
        {!collapsed && (
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-zinc-500 transition-colors duration-150 hover:bg-white/[0.05] hover:text-rose-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <LogOut className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
      {onToggleCollapse && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/[0.06] bg-ink-800/60 px-2 py-1.5 text-[11px] font-medium text-zinc-500 transition-colors duration-150 hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          {collapsed ? (
            <ChevronsRight className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <>
              <ChevronsLeft className="h-3.5 w-3.5" aria-hidden />
              Collapse
            </>
          )}
        </button>
      )}
    </div>
  )
}

/** Desktop sidebar — collapsible to an icon rail. */
export function Sidebar({
  collapsed,
  onToggleCollapse,
  onSignOut,
}: {
  collapsed: boolean
  onToggleCollapse: () => void
  onSignOut: () => void
}) {
  return (
    <aside
      aria-label="Sidebar"
      className={cn(
        'luna-sidebar hidden shrink-0 flex-col border-r border-white/[0.06] bg-ink-900/70 transition-[width] duration-200 lg:flex',
        collapsed ? 'w-[76px]' : 'w-[264px]',
      )}
    >
      <BusinessBlock collapsed={collapsed} />
      <div className="px-3 pb-1 pt-4">
        {!collapsed && (
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-600">
            Menu
          </p>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <NavItems collapsed={collapsed} />
      </div>
      <UserBlock collapsed={collapsed} onToggleCollapse={onToggleCollapse} onSignOut={onSignOut} />
    </aside>
  )
}

/** Mobile slide-over drawer with the same navigation. */
export function MobileDrawer({
  open,
  onClose,
  onSignOut,
}: {
  open: boolean
  onClose: () => void
  onSignOut: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
      <button
        type="button"
        aria-label="Close menu"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
      />
      <div className="luna-sidebar animate-drawer-in absolute inset-y-0 left-0 flex w-72 flex-col border-r border-white/[0.06] bg-ink-900 shadow-pop">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">
            Menu
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            autoFocus
            className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto py-3">
          <NavItems collapsed={false} onNavigate={onClose} />
        </div>
        <UserBlock collapsed={false} onSignOut={onSignOut} />
      </div>
    </div>
  )
}

/** Hook-friendly sign-out used by sidebar + header menus. */
export function useSignOut() {
  const { signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  return async () => {
    try {
      await signOut()
      toast.info('You have been signed out.')
    } finally {
      navigate('/login', { replace: true })
    }
  }
}
