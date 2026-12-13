import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { SendAllButton } from '@/components/SendAllButton'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { NAV } from './nav'

function SidebarLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-foreground',
              isActive && 'bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary',
            )
          }
        >
          <Icon className="size-[18px]" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

function UserMenu() {
  const { user, business, signOut } = useAuth()
  const navigate = useNavigate()
  const initials = (user?.name ?? '?')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-lg p-1 hover:bg-subtle focus:outline-none">
        <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-white">
          {initials}
        </span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block text-sm font-medium">{user?.name}</span>
          <span className="block max-w-40 truncate text-xs text-muted">{business?.name}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <div className="px-2 py-1.5 text-xs text-muted">+91 {user?.mobile_number}</div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/settings')}>Settings</DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            await signOut()
            navigate('/login')
          }}
          className="text-danger"
        >
          <LogOut /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function AppLayout() {
  const [drawer, setDrawer] = useState(false)
  const location = useLocation()
  useEffect(() => setDrawer(false), [location.pathname])
  const current = location.pathname.startsWith('/customers/') ? { label: 'Khata' } : NAV.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)))

  return (
    <div className="min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-card px-3 py-4 lg:flex">
        <div className="px-2 pb-6">
          <Logo />
        </div>
        <SidebarLinks />
        <div className="mt-auto rounded-card bg-primary-soft p-3">
          <p className="text-xs font-medium text-primary">Payment reminders</p>
          <p className="mt-1 text-xs text-muted">Send from your own phone, one by one.</p>
          <SendAllButton size="sm" className="mt-3 w-full" label="Send to All" />
        </div>
      </aside>

      {/* Tablet drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDrawer(false)} />
          <aside className="pt-safe absolute inset-y-0 left-0 flex w-72 flex-col bg-card px-3 py-4 shadow-xl">
            <div className="flex items-center justify-between px-2 pb-6">
              <Logo />
              <Button variant="ghost" size="icon" onClick={() => setDrawer(false)} aria-label="Close menu">
                <X />
              </Button>
            </div>
            <SidebarLinks onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="no-print pt-safe sticky top-0 z-20 border-b bg-card/90 backdrop-blur">
          <div className="flex h-14 items-center gap-2 px-4 md:h-16 md:px-6">
            <Button
              variant="ghost"
              size="icon"
              className="-ml-2 hidden md:inline-flex lg:hidden"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
            >
              <Menu />
            </Button>
            <div className="md:hidden">
              <Logo compact />
            </div>
            <h1 className="truncate text-base font-semibold md:text-lg">{current?.label ?? 'Digital Khata'}</h1>
            <div className="ml-auto flex items-center gap-2">
              <SendAllButton size="sm" className="hidden sm:inline-flex" />
              <UserMenu />
            </div>
          </div>
        </header>

        <main className="mb-safe-nav mx-auto max-w-7xl px-4 py-4 md:mb-0 md:px-6 md:py-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-card md:hidden">
        <div className="grid h-16 grid-cols-4">
          {NAV.map(({ to, short, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted',
                  isActive && 'text-primary',
                )
              }
            >
              <Icon className="size-5" />
              {short}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
