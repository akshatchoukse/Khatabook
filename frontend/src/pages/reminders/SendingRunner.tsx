import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ExternalLink, MessageCircle, MessageSquareText, Pause, Play, SkipForward, Square } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Textarea } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/services/api'
import { khata } from '@/services/khata'
import type { LogStatus, MessageLog, MessageSession } from '@/types'
import { detectIOS, messageLink } from '@/utils/messageLinks'
import { formatPaise } from '@/utils/money'

const STATUS: Record<LogStatus, { label: string; variant: 'default' | 'primary' | 'success' | 'danger' | 'warning' }> = {
  PENDING: { label: 'Pending', variant: 'default' },
  OPENED: { label: 'Opened', variant: 'primary' },
  MARKED_SENT_BY_OWNER: { label: 'Marked sent', variant: 'success' },
  SKIPPED: { label: 'Skipped', variant: 'warning' },
  FAILED_TO_OPEN: { label: 'Could not open', variant: 'danger' },
}
const isOpenStatus = (s: LogStatus) => s === 'PENDING' || s === 'OPENED' || s === 'FAILED_TO_OPEN'

export function SendingRunner({ initial, onFinished }: { initial: MessageSession; onFinished: (s: MessageSession) => void }) {
  const qc = useQueryClient()
  const [session, setSession] = useState(initial)
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [confirmStop, setConfirmStop] = useState(false)
  const ios = detectIOS()

  const logs = session.logs
  const current = useMemo(
    () => logs.find((l) => l.id === currentId && isOpenStatus(l.status)) ?? logs.find((l) => isOpenStatus(l.status)),
    [logs, currentId],
  )
  useEffect(() => {
    setDraft(current?.message_content ?? '')
    setEditing(false)
  }, [current?.id, current?.message_content])

  const applyLog = (log: MessageLog, s: Omit<MessageSession, 'logs'>) => {
    const next = { ...session, ...s, logs: session.logs.map((l) => (l.id === log.id ? { ...l, ...log } : l)) }
    setSession(next)
    if (s.session_status === 'COMPLETED') onFinished(next)
  }

  const update = useMutation({
    mutationFn: (v: { id: string; status?: LogStatus; message_content?: string }) =>
      khata.updateLog(v.id, { status: v.status, message_content: v.message_content }),
    onSuccess: (r) => {
      applyLog(r.log, r.session)
      if (r.log.status === 'MARKED_SENT_BY_OWNER') {
        qc.invalidateQueries({ queryKey: ['eligible'] })
        qc.invalidateQueries({ queryKey: ['dashboard'] })
      }
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const action = useMutation({
    mutationFn: (a: 'pause' | 'resume' | 'stop') => khata.sessionAction(session.id, a),
    onSuccess: (s, a) => {
      setSession(s)
      setConfirmStop(false)
      if (a === 'stop') onFinished(s)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const paused = session.session_status === 'PAUSED'
  const remaining = session.total_customers - session.processed_count
  const pct = session.total_customers ? Math.round((session.processed_count / session.total_customers) * 100) : 0
  const link = current ? messageLink(session.channel, current.mobile_number, current.message_content) : null
  const ChannelIcon = session.channel === 'SMS' ? MessageSquareText : MessageCircle
  const appName = session.channel === 'SMS' ? 'Messages' : 'WhatsApp'

  const onOpen = () => {
    if (!current) return
    if (!link) {
      update.mutate({ id: current.id, status: 'FAILED_TO_OPEN' })
      return
    }
    // Record that the draft was opened. This does NOT mean it was sent.
    update.mutate({ id: current.id, status: 'OPENED' })
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start [&>*]:min-w-0">
      <div className="flex flex-col gap-4">
        <Card className="p-4 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted">
                Sending via {session.channel === 'SMS' ? 'SMS' : 'WhatsApp'} · {paused ? 'Paused' : 'In progress'}
              </p>
              <p className="text-2xl font-semibold tabular-nums">
                {session.processed_count} / {session.total_customers} <span className="text-base font-normal text-muted">done</span>
              </p>
            </div>
            <div className="flex gap-2">
              {paused ? (
                <Button variant="outline" onClick={() => action.mutate('resume')} loading={action.isPending}>
                  <Play /> Resume
                </Button>
              ) : (
                <Button variant="outline" onClick={() => action.mutate('pause')} loading={action.isPending}>
                  <Pause /> Pause
                </Button>
              )}
              <Button variant="outline" className="text-danger" onClick={() => setConfirmStop(true)}>
                <Square /> Stop
              </Button>
            </div>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
            <div><p className="font-semibold text-success">{session.marked_sent_count}</p><p className="text-xs text-muted">Marked sent</p></div>
            <div><p className="font-semibold text-amber-600">{session.skipped_count}</p><p className="text-xs text-muted">Skipped</p></div>
            <div><p className="font-semibold">{remaining}</p><p className="text-xs text-muted">Remaining</p></div>
          </div>
        </Card>

        {paused ? (
          <Card className="p-6 text-center">
            <p className="font-medium">Run paused</p>
            <p className="mt-1 text-sm text-muted">Your progress is saved. Resume whenever you're ready.</p>
          </Card>
        ) : current ? (
          <Card className="p-4 md:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-muted">
                  Customer {current.position + 1} of {session.total_customers}
                </p>
                <p className="truncate text-lg font-semibold">{current.customer_name}</p>
                <p className="text-sm text-muted">+91 {current.mobile_number}</p>
              </div>
              <div className="text-right">
                <p className="text-lg font-semibold tabular-nums text-danger">{formatPaise(current.outstanding_amount_paise)}</p>
                <Badge variant={STATUS[current.status].variant}>{STATUS[current.status].label}</Badge>
              </div>
            </div>

            {editing ? (
              <div className="mt-4 flex flex-col gap-2">
                <Textarea rows={7} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} />
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => { setEditing(false); setDraft(current.message_content) }}>Cancel</Button>
                  <Button size="sm" disabled={!draft.trim()} loading={update.isPending}
                    onClick={() => update.mutate({ id: current.id, message_content: draft }, { onSuccess: () => setEditing(false) })}>
                    Save message
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <p className="whitespace-pre-wrap rounded-lg bg-subtle p-3 text-sm">{current.message_content}</p>
                <Button variant="link" size="sm" className="mt-1" onClick={() => setEditing(true)}>Edit this message</Button>
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2">
              {link ? (
                <Button asChild size="lg" variant={current.status === 'OPENED' ? 'outline' : 'default'}>
                  <a
                    href={link}
                    onClick={onOpen}
                    {...(session.channel === 'WHATSAPP' && !ios ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  >
                    <ChannelIcon /> {current.status === 'OPENED' ? `Open ${appName} again` : `Open ${appName}`}
                    <ExternalLink className="opacity-60" />
                  </a>
                </Button>
              ) : (
                <Button size="lg" variant="outline" onClick={onOpen}>Invalid number: mark as could not open</Button>
              )}
              {current.status === 'OPENED' && (
                <p className="text-center text-xs text-muted">
                  Did you press <b>Send</b> in {appName}? Confirm below. We can't see whether it was delivered.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="lg" disabled={update.isPending}
                  onClick={() => update.mutate({ id: current.id, status: 'SKIPPED' })}>
                  <SkipForward /> Skip
                </Button>
                <Button variant="success" size="lg" disabled={current.status !== 'OPENED' || update.isPending}
                  onClick={() => update.mutate({ id: current.id, status: 'MARKED_SENT_BY_OWNER' })}>
                  <CheckCircle2 /> Mark as sent
                </Button>
              </div>
              {current.status !== 'OPENED' && (
                <p className="text-center text-xs text-muted">Open {appName} first, then mark it as sent.</p>
              )}
            </div>
          </Card>
        ) : null}
      </div>

      <Card className="overflow-hidden lg:sticky lg:top-24">
        <p className="border-b px-4 py-3 text-sm font-semibold">Queue</p>
        <div className="max-h-[50dvh] divide-y overflow-y-auto lg:max-h-[65dvh]">
          {logs.map((l) => (
            <button
              key={l.id}
              disabled={!isOpenStatus(l.status) || paused}
              onClick={() => setCurrentId(l.id)}
              className={cn(
                'flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm disabled:cursor-default',
                current?.id === l.id && 'bg-primary-soft',
              )}
            >
              <span className="w-6 text-xs text-muted">{l.position + 1}</span>
              <span className="min-w-0 flex-1 truncate">{l.customer_name}</span>
              <Badge variant={STATUS[l.status].variant}>{STATUS[l.status].label}</Badge>
            </button>
          ))}
        </div>
      </Card>

      <ConfirmDialog
        open={confirmStop}
        onOpenChange={setConfirmStop}
        title="Stop this reminder run?"
        description={`${session.processed_count} done so far will be kept. The remaining ${remaining} won't be sent in this run.`}
        confirmLabel="Stop run"
        danger
        loading={action.isPending}
        onConfirm={() => action.mutate('stop')}
      />
    </div>
  )
}
