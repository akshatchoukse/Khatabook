import { Outlet } from 'react-router-dom'
import { Logo } from '@/components/Logo'

export function AuthLayout() {
  return (
    <div className="pt-safe pb-safe flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <Outlet />
        <p className="mt-8 text-center text-xs text-muted">Your khata, safe and simple.</p>
      </div>
    </div>
  )
}
