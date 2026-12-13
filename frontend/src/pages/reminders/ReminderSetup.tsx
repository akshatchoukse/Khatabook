import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { BellOff, CheckCircle2, MessageCircle, MessageSquareText, Pencil, Search, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { TodayStatus } from '@/components/khata/TodayStatus'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/services/api'
import { khata } from '@/services/khata'
import type { Channel, Customer, MessageSession } from '@/types'
import { formatDate, formatDateTime } from '@/utils/dates'
import { formatPaise } from '@/utils/money'
import { renderTemplate, templateProblems, usesDueDate } from '@/utils/template'

export function ChannelToggle({ value, onChange }: { value: Channel; onChange: (c: Channel) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(
        [
          ['WHATSAPP', 'WhatsApp', MessageCircle],
          ['SMS', 'SMS', MessageSquareText],
        ] as const
      ).map(([k, label, Icon]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          className={cn(
            'flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-medium text-muted',
            value === k && 'border-primary bg-primary-soft text-primary',
          )}
        >
          <Icon className="size-4" /> {label}
        </button>
      ))}
    </div>
  )
}

export function ReminderSetup({
  onlyCustomerId,
  onStarted,
}: {
  onlyCustomerId?: string | null
  onStarted: (s: MessageSession) => void
}) {
  const { business } = useAuth()
  const eligible = useQuery({ queryKey: ['eligible'], queryFn: khata.eligible })
  const templates = useQuery({ queryKey: ['templates'], queryFn: khata.templates })

  const [channel, setChannel] = useState<Channel>('WHATSAPP')
  const [templateId, setTemplateId] = useState<string>('')
  const [customBody, setCustomBody] = useState<string | null>(null)
  const [dueDate, setDueDate] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [initialised, setInitialised] = useState(false)
  const [show, setShow] = useState<'all' | 'pending' | 'sent'>('pending')

  const customers = useMemo(() => eligible.data?.customers ?? [], [eligible.data])

  useEffect(() => {
    if (!eligible.data || !templates.data || initialised) return
    setChannel(eligible.data.default_channel)
    const def = templates.data.templates.find((t) => t.is_default) ?? templates.data.templates[0]
    setTemplateId(def?.id ?? '')
    // Pre-select only the customers who haven't been sent a reminder today.
    const ids = onlyCustomerId
      ? customers.filter((c) => c.id === onlyCustomerId).map((c) => c.id)
      : customers.filter((c) => !c.sent_today).map((c) => c.id)
    setSelected(new Set(ids))
    if (onlyCustomerId || ids.length === 0) setShow('all')
    setInitialised(true)
  }, [eligible.data, templates.data, customers, onlyCustomerId, initialised])

  const template = templates.data?.templates.find((t) => t.id === templateId)
  const body = customBody ?? template?.body ?? ''
  const problem = templateProblems(body)
  const needsDue = usesDueDate(body)

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    return customers
      .filter((c) => (show === 'all' ? true : show === 'sent' ? c.sent_today : !c.sent_today))
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (digits.length >= 3 && c.mobile_number.includes(digits)))
  }, [customers, search, show])

  const chosen = customers.filter((c) => selected.has(c.id))
  const chosenTotal = chosen.reduce((s, c) => s + c.balance_paise, 0)
  const preview = (c: { name: string; title?: Customer['title']; balance_paise: number }) =>
    renderTemplate(body, {
      customer_name: c.name,
      title: c.title,
      balance_paise: c.balance_paise,
      business_name: business?.name ?? '',
      business_mobile: business?.mobile_number ?? '',
      due_date: dueDate,
    })

  const start = useMutation({
    mutationFn: () =>
      khata.startSession({
        customer_ids: chosen.map((c) => c.id),
        channel,
        template_id: customBody === null ? templateId : undefined,
        custom_body: customBody ?? undefined,
        due_date: dueDate,
      }),
    onSuccess: (s) => {
      if (s.excluded_count) toast.info(`${s.excluded_count} customer(s) were no longer eligible and were left out.`)
      onStarted(s)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (eligible.isLoading || templates.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  if (eligible.isError) return <p className="text-sm text-danger">{errorMessage(eligible.error)}</p>

  if (customers.length === 0)
    return (
      <Card>
        <EmptyState
          icon={BellOff}
          title="No one to remind right now"
          description={`Reminders go to active customers with reminders on and at least ${formatPaise(
            eligible.data?.min_outstanding_paise ?? 100,
          )} due. You can change the minimum in Settings.`}
          action={<Button asChild variant="outline"><Link to="/customers">View customers</Link></Button>}
        />
      </Card>
    )

  const allVisibleSelected = visible.length > 0 && visible.every((c) => selected.has(c.id))

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start [&>*]:min-w-0">
      <div className="flex flex-col gap-4">
        <TodayStatus sent={eligible.data!.sent_today_count} total={eligible.data!.total_customers} />

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Eligible customers" value={String(eligible.data!.total_customers)} />
          <Stat label="Total outstanding" value={formatPaise(eligible.data!.total_outstanding_paise)} tone="text-danger" />
          <Stat label="Selected" value={String(chosen.length)} />
          <Stat label="Selected amount" value={formatPaise(chosenTotal)} />
        </div>

        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter customers" className="pl-9" type="search" />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelected(new Set([...selected, ...visible.map((c) => c.id)]))}>
                Select all
              </Button>
              <Button variant="outline" size="sm" onClick={() => {
                const next = new Set(selected)
                visible.forEach((c) => next.delete(c.id))
                setSelected(next)
              }}>
                Deselect all
              </Button>
            </div>
          </div>
          <div className="flex gap-1 overflow-x-auto border-b px-4 py-2">
            {(
              [
                ['pending', `Not sent today (${eligible.data!.remaining_today_count})`],
                ['sent', `Sent today (${eligible.data!.sent_today_count})`],
                ['all', `All (${eligible.data!.total_customers})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setShow(k)}
                className={cn(
                  'whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium text-muted',
                  show === k && 'border-primary bg-primary-soft text-primary',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-3 border-b bg-subtle/50 px-4 py-2 text-xs font-medium text-muted">
            <Checkbox
              checked={allVisibleSelected ? true : visible.some((c) => selected.has(c.id)) ? 'indeterminate' : false}
              onCheckedChange={(v) => {
                const next = new Set(selected)
                visible.forEach((c) => (v ? next.add(c.id) : next.delete(c.id)))
                setSelected(next)
              }}
              aria-label="Select all shown"
            />
            {visible.length} shown · {chosen.length} selected
          </label>
          <div className="max-h-[60dvh] divide-y overflow-y-auto">
            {visible.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-muted">
                {show === 'pending' ? 'Everyone has been sent a reminder today ✓' : 'No customers here.'}
              </p>
            )}
            {visible.map((c) => (
              <div key={c.id} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <Checkbox
                    checked={selected.has(c.id)}
                    onCheckedChange={(v) => {
                      const next = new Set(selected)
                      if (v) next.add(c.id)
                      else next.delete(c.id)
                      setSelected(next)
                    }}
                    aria-label={`Select ${c.name}`}
                  />
                  <button className="min-w-0 flex-1 text-left" onClick={() => setExpanded(expanded === c.id ? null : c.id)}>
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {c.sent_today && <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Sent today" />}
                      <span className="truncate">{c.name}</span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {c.sent_today && c.sent_today_at ? (
                        <span className="text-success">Sent today {formatDateTime(c.sent_today_at).split(', ')[1]}</span>
                      ) : (
                        <>+91 {c.mobile_number} · Last paid {formatDate(c.last_payment_at)}</>
                      )}
                    </p>
                  </button>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums text-danger">{formatPaise(c.balance_paise)}</p>
                    <Badge className="mt-0.5">{c.preferred_channel === 'SMS' ? 'SMS' : 'WhatsApp'}</Badge>
                  </div>
                </div>
                {expanded === c.id && (
                  <p className="ml-8 mt-2 whitespace-pre-wrap rounded-lg bg-subtle p-3 text-sm">{preview(c)}</p>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="lg:sticky lg:top-24">
        <CardHeader>
          <CardTitle>Message</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label="Send via">
            <ChannelToggle value={channel} onChange={setChannel} />
          </Field>
          <Field label="Template" htmlFor="tpl">
            <NativeSelect id="tpl" value={templateId} onChange={(e) => { setTemplateId(e.target.value); setCustomBody(null) }}>
              {templates.data?.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.language === 'hi' ? 'Hindi' : 'English'}){t.is_default ? ' · default' : ''}
                </option>
              ))}
            </NativeSelect>
          </Field>
          {customBody === null ? (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium">Preview</span>
                <Button variant="link" size="sm" onClick={() => setCustomBody(template?.body ?? '')}>
                  <Pencil className="size-3" /> Edit message
                </Button>
              </div>
              <p className="whitespace-pre-wrap rounded-lg bg-subtle p-3 text-sm">
                {preview(chosen[0] ?? { name: 'Customer', balance_paise: 0 })}
              </p>
            </div>
          ) : (
            <Field label="Message (for this run)" htmlFor="custom" error={problem ?? undefined}
              hint="Use {{greeting}}, {{title}}, {{customer_name}}, {{outstanding_amount}}, {{business_name}}, {{business_mobile}}, {{due_date}}">
              <Textarea id="custom" rows={7} value={customBody} onChange={(e) => setCustomBody(e.target.value)} />
              <Button variant="link" size="sm" className="self-start" onClick={() => setCustomBody(null)}>
                Use template instead
              </Button>
            </Field>
          )}
          {needsDue && (
            <Field label="Due date" htmlFor="due" hint="Filled in for {{due_date}}">
              <Input id="due" value={dueDate} onChange={(e) => setDueDate(e.target.value)} placeholder="e.g. 20-12-2026" />
            </Field>
          )}
          <div className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-foreground">
            Messages are not sent automatically. Each one opens in your phone's {channel === 'SMS' ? 'Messages' : 'WhatsApp'} app,
            where <b>you press Send</b>, then come back here and mark it.
          </div>
          <Button
            size="lg"
            disabled={!chosen.length || !!problem || (needsDue && !dueDate.trim())}
            loading={start.isPending}
            onClick={() => start.mutate()}
          >
            <Send /> Start sending ({chosen.length})
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-card border bg-card px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={cn('text-lg font-semibold tabular-nums', tone)}>{value}</p>
    </div>
  )
}
