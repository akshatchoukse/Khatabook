import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import type { Customer } from '@/types'
import { formatDate } from '@/utils/dates'
import { BalanceText } from './Balance'

export function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
      {initials}
    </span>
  )
}

export function CustomerRow({ c }: { c: Customer }) {
  return (
    <Link
      to={`/customers/${c.id}`}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-subtle/60 active:bg-subtle"
    >
      <Avatar name={c.name} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{c.name}</p>
        <p className="truncate text-xs text-muted">
          {c.last_transaction_at ? `Last entry ${formatDate(c.last_transaction_at)}` : `+91 ${c.mobile_number}`}
          {c.status === 'ARCHIVED' && ' · Archived'}
        </p>
      </div>
      <BalanceText paise={c.balance_paise} />
      <ChevronRight className="size-4 shrink-0 text-muted" />
    </Link>
  )
}

export function CustomerListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-5 w-20" />
        </div>
      ))}
    </div>
  )
}
