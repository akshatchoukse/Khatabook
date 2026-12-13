import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { errorMessage } from '@/services/api'
import { khata } from '@/services/khata'
import type { MessageSession } from '@/types'
import { ReminderSetup } from './ReminderSetup'
import { SendingRunner } from './SendingRunner'

export default function RemindersPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const onlyCustomer = params.get('customer')
  const [finished, setFinished] = useState<MessageSession | null>(null)
  // The open run lives on the server, so leaving for WhatsApp / reloading Safari resumes exactly here.
  const active = useQuery({ queryKey: ['active-session'], queryFn: khata.activeSession, staleTime: 0, refetchOnWindowFocus: false })

  const finish = (s: MessageSession) => {
    setFinished(s)
    qc.setQueryData(['active-session'], null)
    qc.invalidateQueries({ queryKey: ['eligible'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }

  if (active.isLoading) return <Skeleton className="h-64 w-full" />
  if (active.isError) return <p className="text-sm text-danger">{errorMessage(active.error)}</p>

  if (finished)
    return (
      <Card className="mx-auto max-w-lg p-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" />
        <h2 className="mt-3 text-lg font-semibold">
          {finished.session_status === 'COMPLETED' ? 'All reminders done' : 'Reminder run stopped'}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {finished.marked_sent_count} marked as sent by you · {finished.skipped_count} skipped
          {finished.session_status === 'STOPPED' &&
            ` · ${finished.total_customers - finished.processed_count} not processed`}
        </p>
        <p className="mt-2 text-xs text-muted">"Marked sent" means you confirmed it. Delivery isn't checked.</p>
        <Button
          className="mt-6"
          onClick={() => {
            setFinished(null)
            setParams({})
            qc.invalidateQueries({ queryKey: ['eligible'] })
          }}
        >
          Start a new reminder run
        </Button>
      </Card>
    )

  if (active.data)
    return <SendingRunner key={active.data.id} initial={active.data} onFinished={finish} />

  return (
    <ReminderSetup
      onlyCustomerId={onlyCustomer}
      onStarted={(s) => qc.setQueryData(['active-session'], s)}
    />
  )
}
