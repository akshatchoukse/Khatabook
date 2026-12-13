import { cn } from '@/lib/utils'
import { formatPaise } from '@/utils/money'

/** Positive balance = customer owes the shop ("You'll get"). Negative = advance ("You'll give"). */
// eslint-disable-next-line react-refresh/only-export-components
export function balanceLabel(paise: number) {
  if (paise > 0) return { text: "You'll get", hindi: 'Lena hai', tone: 'text-danger' }
  if (paise < 0) return { text: "You'll give", hindi: 'Dena hai', tone: 'text-success' }
  return { text: 'Settled', hindi: 'Hisaab barabar', tone: 'text-muted' }
}

export function BalanceText({ paise, className, showLabel = true }: { paise: number; className?: string; showLabel?: boolean }) {
  const l = balanceLabel(paise)
  return (
    <div className={cn('text-right', className)}>
      <p className={cn('font-semibold tabular-nums', l.tone)}>{formatPaise(Math.abs(paise))}</p>
      {showLabel && <p className="text-[11px] text-muted">{l.text}</p>}
    </div>
  )
}
