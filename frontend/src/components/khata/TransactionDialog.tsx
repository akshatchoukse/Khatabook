import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, NativeSelect } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { errorMessage, newIdempotencyKey } from '@/services/api'
import { khata } from '@/services/khata'
import type { Customer, TxnType } from '@/types'
import { todayISO } from '@/utils/dates'
import { formatPaise, rupeesToPaise } from '@/utils/money'
import { transactionSchema } from '@/validations/khata'
import { MoneyInput } from './MoneyInput'

type Values = z.infer<typeof transactionSchema>

const COPY: Record<TxnType, { title: string; sub: string; button: string; variant: 'danger' | 'success' }> = {
  CREDIT: { title: 'You gave (Udhaar diya)', sub: 'Goods or money given on credit', button: 'Save udhaar', variant: 'danger' },
  DEBIT: { title: 'You got (Payment mila)', sub: 'Payment received from customer', button: 'Save payment', variant: 'success' },
}

const blank = (): Values => ({
  amount: '',
  description: '',
  transaction_date: todayISO(),
  payment_method: 'CASH',
  reference_number: '',
})

export function TransactionDialog({
  open,
  onOpenChange,
  customer,
  type,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  customer: Pick<Customer, 'id' | 'name' | 'balance_paise'>
  type: TxnType
}) {
  const qc = useQueryClient()
  // One idempotency key per opened form: double taps and network retries can't create two entries.
  const key = useRef(newIdempotencyKey())
  const { register, handleSubmit, reset, watch, formState } = useForm<Values>({
    resolver: zodResolver(transactionSchema),
    defaultValues: blank(),
  })
  const { errors } = formState
  useEffect(() => {
    if (open) {
      key.current = newIdempotencyKey()
      reset(blank())
    }
  }, [open, reset])

  const save = useMutation({
    mutationFn: (v: Values) =>
      khata.addTransaction(
        {
          customer_id: customer.id,
          type,
          amount_paise: rupeesToPaise(v.amount)!,
          description: v.description.trim(),
          transaction_date: v.transaction_date,
          payment_method: v.payment_method,
          reference_number: v.reference_number.trim(),
        },
        key.current,
      ),
    onSuccess: () => {
      toast.success(`${type === 'CREDIT' ? 'Udhaar' : 'Payment'} saved`)
      ;['customers', 'dashboard', 'eligible'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      qc.invalidateQueries({ queryKey: ['ledger', customer.id] })
      qc.invalidateQueries({ queryKey: ['customer', customer.id] })
      onOpenChange(false)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const amountPaise = rupeesToPaise(watch('amount') || '') ?? 0
  const projected = customer.balance_paise + (type === 'CREDIT' ? amountPaise : -amountPaise)
  const c = COPY[type]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={c.title} description={`${customer.name} · ${c.sub}`}>
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="flex flex-col gap-4" noValidate>
          <Field label="Amount" htmlFor="t-amt" error={errors.amount?.message}>
            <MoneyInput id="t-amt" {...register('amount')} aria-invalid={!!errors.amount} />
          </Field>
          <Field label="Details (optional)" htmlFor="t-desc">
            <Input
              id="t-desc"
              placeholder={type === 'CREDIT' ? 'e.g. Rice 10kg, oil' : 'e.g. Cash received'}
              {...register('description')}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <Field label="Date" htmlFor="t-date" error={errors.transaction_date?.message}>
              <Input id="t-date" type="date" max={todayISO()} {...register('transaction_date')} />
            </Field>
            <Field label="Mode" htmlFor="t-mode">
              <NativeSelect id="t-mode" {...register('payment_method')}>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="OTHER">Other</option>
              </NativeSelect>
            </Field>
          </div>
          {watch('payment_method') !== 'CASH' && (
            <Field label="Reference / UTR (optional)" htmlFor="t-ref">
              <Input id="t-ref" {...register('reference_number')} />
            </Field>
          )}
          {amountPaise > 0 && (
            <p className="rounded-lg bg-subtle px-3 py-2 text-sm text-muted">
              New balance:{' '}
              <span
                className={cn(
                  'font-semibold',
                  projected > 0 ? 'text-danger' : projected < 0 ? 'text-success' : 'text-foreground',
                )}
              >
                {formatPaise(Math.abs(projected))}{' '}
                {projected > 0 ? "you'll get" : projected < 0 ? "you'll give" : 'settled'}
              </span>
            </p>
          )}
          <Button type="submit" size="lg" variant={c.variant} loading={save.isPending}>
            {c.button}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
