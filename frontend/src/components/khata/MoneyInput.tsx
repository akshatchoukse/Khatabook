import * as React from 'react'
import { cn } from '@/lib/utils'

export const MoneyInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">₹</span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        className={cn(
          'flex h-12 w-full rounded-lg border bg-card pl-7 pr-3 text-lg font-semibold tabular-nums placeholder:text-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary aria-[invalid=true]:border-danger',
          className,
        )}
        {...props}
      />
    </div>
  ),
)
MoneyInput.displayName = 'MoneyInput'
