import { BellRing, LayoutDashboard, Settings, Users, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  short: string
  icon: LucideIcon
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard },
  { to: '/customers', label: 'Customers', short: 'Customers', icon: Users },
  { to: '/reminders', label: 'Payment Reminders', short: 'Remind', icon: BellRing },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: Settings },
]
