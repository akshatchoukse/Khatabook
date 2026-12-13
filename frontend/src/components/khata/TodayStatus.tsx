import { CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function TodayStatus({ sent, total, compact }: { sent: number; total: number; compact?: boolean }) {
  const done = total > 0 && sent >= total
  const pct = total ? Math.round((sent / total) * 100) : 0
  return (
    <div className={cn('rounded-card border px-4 py-3', done ? 'border-success/30 bg-success-soft' : 'bg-card')}>
      <div className="flex items-center gap-3">
        <CheckCircle2 className={cn('size-6 shrink-0', done ? 'text-success' : 'text-muted/40')} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {done ? 'Aaj sabko reminder bhej diya' : `Aaj ${sent} / ${total} ko reminder bheja`}
          </p>
          <p className="text-xs text-muted">
            {done
              ? `${total} customer${total === 1 ? '' : 's'} · marked sent by you today`
              : `${total - sent} baaki hai${compact ? '' : ' · ticks reset every day at midnight'}`}
          </p>
        </div>
      </div>
      {!done && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle">
          <div className="h-full rounded-full bg-success transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  )
}
