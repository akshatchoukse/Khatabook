import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BellRing, BookOpen, Pencil, Phone, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { balanceLabel } from '@/components/khata/Balance'
import { CustomerFormDialog } from '@/components/khata/CustomerFormDialog'
import { Avatar } from '@/components/khata/CustomerList'
import { TransactionDialog } from '@/components/khata/TransactionDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/services/api'
import { khata } from '@/services/khata'
import type { LedgerEntry, TxnType } from '@/types'
import { daysAgoISO, formatDateTime, todayISO } from '@/utils/dates'
import { formatPaise } from '@/utils/money'

type RangeKey = 'all' | 'today' | '7' | '30' | 'custom'
const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: '7', label: '7 days' },
  { key: '30', label: '30 days' },
  { key: 'custom', label: 'Custom' },
]
const METHOD: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', BANK_TRANSFER: 'Bank', OTHER: 'Other' }

export default function CustomerLedgerPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [range, setRange] = useState<RangeKey>('all')
  const [custom, setCustom] = useState({ from: daysAgoISO(30), to: todayISO() })
  const [txnType, setTxnType] = useState<TxnType | null>(null)
  const [editing, setEditing] = useState(false)
  const [reversing, setReversing] = useState<LedgerEntry | null>(null)

  const params = useMemo(() => {
    if (range === 'today') return { from: todayISO(), to: todayISO() }
    if (range === '7') return { from: daysAgoISO(6), to: todayISO() }
    if (range === '30') return { from: daysAgoISO(29), to: todayISO() }
    if (range === 'custom') return custom
    return {}
  }, [range, custom])

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['ledger', id, params],
    queryFn: () => khata.ledger(id, params),
  })

  const reverse = useMutation({
    mutationFn: (e: LedgerEntry) => khata.reverseTransaction(e.id, ''),
    onSuccess: () => {
      toast.success('Entry reversed. A correction entry was added.')
      ;['customers', 'dashboard', 'eligible'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      qc.invalidateQueries({ queryKey: ['ledger', id] })
      setReversing(null)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isError)
    return (
      <EmptyState
        icon={BookOpen}
        title="Could not open this khata"
        description={errorMessage(error)}
        action={<Button onClick={() => refetch()}>Retry</Button>}
      />
    )

  const c = data?.customer
  const bal = c ? balanceLabel(c.balance_paise) : null
  const archived = c?.status === 'ARCHIVED'

  return (
    <div className="flex flex-col gap-4 pb-24 md:pb-0">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="-ml-2" onClick={() => navigate(-1)} aria-label="Back">
          <ArrowLeft />
        </Button>
        {c ? (
          <>
            <Avatar name={c.name} />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-semibold">{c.name}</h2>
              <a href={`tel:+91${c.mobile_number}`} className="inline-flex items-center gap-1 text-sm text-muted">
                <Phone className="size-3.5" /> +91 {c.mobile_number}
              </a>
            </div>
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil /> <span className="hidden sm:inline">Edit</span>
            </Button>
          </>
        ) : (
          <Skeleton className="h-10 w-48" />
        )}
      </div>

      {archived && (
        <div className="rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm">
          This customer is archived. Restore them from Customers to add new entries.
        </div>
      )}

      <Card className="p-4 md:p-6">
        {isLoading || !c || !bal ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-muted">{bal.text} · {bal.hindi}</p>
              <p className={cn('text-3xl font-semibold tabular-nums', bal.tone)}>
                {formatPaise(Math.abs(c.balance_paise))}
              </p>
              <p className="mt-1 text-xs text-muted">
                Total udhaar {formatPaise(c.total_credit_paise)} · Paid {formatPaise(c.total_debit_paise)}
                {c.opening_balance_paise !== 0 && ` · Opening ${formatPaise(c.opening_balance_paise)}`}
              </p>
            </div>
            {c.balance_paise > 0 && !archived && (
              <Button variant="soft" asChild>
                <Link to={`/reminders?customer=${c.id}`}>
                  <BellRing /> Send reminder
                </Link>
              </Button>
            )}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRange(r.key)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium text-muted',
              range === r.key && 'border-primary bg-primary-soft text-primary',
            )}
          >
            {r.label}
          </button>
        ))}
        {range === 'custom' && (
          <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:flex sm:w-auto">
            <Input type="date" value={custom.from} max={custom.to}
              onChange={(e) => setCustom((v) => ({ ...v, from: e.target.value }))} className="h-9" aria-label="From" />
            <span className="text-muted">–</span>
            <Input type="date" value={custom.to} min={custom.from} max={todayISO()}
              onChange={(e) => setCustom((v) => ({ ...v, to: e.target.value }))} className="h-9" aria-label="To" />
          </div>
        )}
      </div>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-[1fr_88px_88px] gap-2 border-b bg-subtle/60 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-muted md:grid-cols-[1fr_120px_120px_130px]">
          <span>Entries</span>
          <span className="text-right">You gave</span>
          <span className="text-right">You got</span>
          <span className="hidden text-right md:block">Balance</span>
        </div>
        {isLoading ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : data && data.entries.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={range === 'all' ? 'No entries yet' : 'No entries in this period'}
            description={range === 'all' ? 'Record udhaar given or payment received using the buttons below.' : undefined}
          />
        ) : (
          <div className="divide-y">
            {data?.entries.map((e) => <EntryRow key={e.id} e={e} onReverse={() => setReversing(e)} />)}
          </div>
        )}
        {data && range !== 'all' && (
          <div className="flex justify-between border-t bg-subtle/40 px-4 py-2 text-xs text-muted">
            <span>Balance before period: {formatPaise(data.balance_before_range_paise)}</span>
            <span>
              Gave {formatPaise(data.range_credit_paise)} · Got {formatPaise(data.range_debit_paise)}
            </span>
          </div>
        )}
        {data && range === 'all' && data.opening_balance_paise !== 0 && (
          <div className="flex justify-between border-t bg-subtle/40 px-4 py-2 text-xs text-muted">
            <span>Opening balance</span>
            <span className="tabular-nums">{formatPaise(data.opening_balance_paise)}</span>
          </div>
        )}
      </Card>

      {c && !archived && (
        <div className="no-print fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 grid grid-cols-2 gap-3 border-t bg-card p-3 md:static md:border-0 md:bg-transparent md:p-0">
          <Button variant="danger" size="lg" onClick={() => setTxnType('CREDIT')}>
            You gave ₹ <span className="hidden font-normal opacity-80 sm:inline">(Udhaar)</span>
          </Button>
          <Button variant="success" size="lg" onClick={() => setTxnType('DEBIT')}>
            You got ₹ <span className="hidden font-normal opacity-80 sm:inline">(Payment)</span>
          </Button>
        </div>
      )}

      {c && (
        <>
          <TransactionDialog open={!!txnType} onOpenChange={(v) => !v && setTxnType(null)} customer={c} type={txnType ?? 'CREDIT'} />
          <CustomerFormDialog open={editing} onOpenChange={setEditing} customer={c} />
        </>
      )}
      <ConfirmDialog
        open={!!reversing}
        onOpenChange={(v) => !v && setReversing(null)}
        title="Reverse this entry?"
        description={
          reversing
            ? `A correction entry of ${formatPaise(reversing.amount_paise)} will be added. The original stays in history.`
            : ''
        }
        confirmLabel="Reverse entry"
        danger
        loading={reverse.isPending}
        onConfirm={() => reversing && reverse.mutate(reversing)}
      />
    </div>
  )
}

function EntryRow({ e, onReverse }: { e: LedgerEntry; onReverse: () => void }) {
  const isCredit = e.type === 'CREDIT'
  const reversed = !!e.reversed_by
  return (
    <div className={cn('grid grid-cols-[1fr_88px_88px] items-center gap-2 px-4 py-3 md:grid-cols-[1fr_120px_120px_130px]', reversed && 'opacity-60')}>
      <div className="min-w-0">
        <p className="text-xs text-muted">{formatDateTime(e.transaction_date)}</p>
        <p className={cn('truncate text-sm', reversed && 'line-through')}>
          {e.description || (isCredit ? 'Udhaar' : 'Payment')}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted md:hidden">Bal. {formatPaise(e.balance_paise)}</span>
          {!isCredit && !e.is_reversal && <Badge>{METHOD[e.payment_method]}</Badge>}
          {e.is_reversal && <Badge variant="warning">Correction</Badge>}
          {reversed && <Badge variant="warning">Reversed</Badge>}
          {!e.is_reversal && !reversed && (
            <button onClick={onReverse} className="inline-flex items-center gap-0.5 text-[11px] text-muted hover:text-danger">
              <Undo2 className="size-3" /> Reverse
            </button>
          )}
        </div>
      </div>
      <span className={cn('text-right text-sm font-semibold tabular-nums', isCredit ? 'text-danger' : 'text-transparent')}>
        {isCredit ? formatPaise(e.amount_paise) : '—'}
      </span>
      <span className={cn('text-right text-sm font-semibold tabular-nums', !isCredit ? 'text-success' : 'text-transparent')}>
        {!isCredit ? formatPaise(e.amount_paise) : '—'}
      </span>
      <span className="hidden text-right text-sm tabular-nums text-muted md:block">
        {formatPaise(e.balance_paise)}
      </span>
    </div>
  )
}
