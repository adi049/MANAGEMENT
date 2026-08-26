import {
  Archive,
  Bell,
  CreditCard,
  FileBarChart,
  BriefcaseBusiness,
  LayoutDashboard,
  Layers,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

/** Single source of truth for primary navigation. */
export const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/members', label: 'Members', icon: Users },
  { to: '/payments', label: 'Payments', icon: CreditCard },
  { to: '/reports', label: 'Reports', icon: FileBarChart },
  { to: '/operations', label: 'Operations', icon: BriefcaseBusiness },
  { to: '/plans', label: 'Plans', icon: Layers },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/archive', label: 'Archive', icon: Archive },
  { to: '/settings', label: 'Settings', icon: Settings },
]

/** Bottom bar on mobile (most-used destinations). */
export const MOBILE_NAV_ITEMS: ReadonlyArray<NavItem> = [
  NAV_ITEMS[0],
  NAV_ITEMS[1],
  NAV_ITEMS[2],
  NAV_ITEMS[3],
  NAV_ITEMS[4], // Operations — Archive remains in the sidebar/drawer
]

const PAGE_META: ReadonlyArray<{ match: string; title: string; subtitle: string }> = [
  { match: '/dashboard', title: 'Dashboard', subtitle: 'Business overview' },
  { match: '/members/new', title: 'Add Member', subtitle: 'Create a new membership' },
  { match: '/members', title: 'Members', subtitle: 'Directory, profiles and statuses' },
  { match: '/payments', title: 'Payments', subtitle: 'Collections and dues' },
  { match: '/reports', title: 'Reports & Export', subtitle: 'Excel and PDF reports' },
  { match: '/operations', title: 'Operations', subtitle: 'Expenses, check-ins, seats and activity' },
  { match: '/plans', title: 'Plans', subtitle: 'Membership plans' },
  { match: '/notifications', title: 'Notifications', subtitle: 'Alerts and updates' },
  { match: '/archive', title: 'Archive', subtitle: 'Inactive members and retention' },
  { match: '/settings', title: 'Settings', subtitle: 'Workspace preferences' },
]

export function pageMeta(pathname: string): { title: string; subtitle: string } {
  const hit = PAGE_META.find((m) => pathname.startsWith(m.match))
  return hit ?? { title: 'LUNA MANAGEMENT', subtitle: '' }
}
