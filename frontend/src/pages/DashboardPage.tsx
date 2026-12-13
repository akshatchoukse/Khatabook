import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CustomerBrowser } from '@/components/khata/CustomerBrowser'
import { TodayStatus } from '@/components/khata/TodayStatus'
import { SendAllButton } from '@/components/SendAllButton'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/contexts/AuthContext'
import { khata } from '@/services/khata'
import { formatPaise } from '@/utils/money'

export default function DashboardPage() {
  const { business } = useAuth()
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: khata.dashboard })

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Namaste 👋</p>
          <h2 className="text-xl font-semibold">{business?.name}</h2>
        </div>
        <SendAllButton className="w-full sm:w-auto" />
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4">
        <Card className="p-4 md:p-6">
          <div className="flex items-center gap-2 text-sm text-muted">
            <span className="grid size-7 place-items-center rounded-full bg-danger-soft text-danger">
              <ArrowUpRight className="size-4" />
            </span>
            You'll get
          </div>
          {isLoading ? (
            <Skeleton className="mt-3 h-8 w-32" />
          ) : (
            <p className="mt-2 text-2xl font-semibold tabular-nums text-danger md:text-3xl">
              {formatPaise(data?.to_get_paise ?? 0)}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">
            Lena hai · {data?.to_get_count ?? 0} customer{data?.to_get_count === 1 ? '' : 's'}
          </p>
        </Card>
        <Card className="p-4 md:p-6">
          <div className="flex items-center gap-2 text-sm text-muted">
            <span className="grid size-7 place-items-center rounded-full bg-success-soft text-success">
              <ArrowDownLeft className="size-4" />
            </span>
            You'll give
          </div>
          {isLoading ? (
            <Skeleton className="mt-3 h-8 w-32" />
          ) : (
            <p className="mt-2 text-2xl font-semibold tabular-nums text-success md:text-3xl">
              {formatPaise(data?.to_give_paise ?? 0)}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">
            Dena hai · {data?.to_give_count ?? 0} customer{data?.to_give_count === 1 ? '' : 's'}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm md:gap-4">
        <div className="rounded-card border bg-card px-4 py-3">
          <p className="text-xs text-muted">Today's udhaar</p>
          <p className="font-semibold tabular-nums">{formatPaise(data?.today_credit_paise ?? 0)}</p>
        </div>
        <div className="rounded-card border bg-card px-4 py-3">
          <p className="text-xs text-muted">Today's collection</p>
          <p className="font-semibold tabular-nums">{formatPaise(data?.today_collection_paise ?? 0)}</p>
        </div>
      </div>

      {data && data.reminders_today.eligible > 0 && (
        <Link to="/reminders" className="block transition-opacity hover:opacity-90">
          <TodayStatus sent={data.reminders_today.sent} total={data.reminders_today.eligible} compact />
        </Link>
      )}

      <CustomerBrowser />
    </div>
  )
}
