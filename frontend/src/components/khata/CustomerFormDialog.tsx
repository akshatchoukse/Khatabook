import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { errorMessage, fieldErrors } from '@/services/api'
import { khata, type CustomerInput } from '@/services/khata'
import type { Customer } from '@/types'
import { formatPaise, rupeesToPaise } from '@/utils/money'
import { normalizeIndianMobile } from '@/utils/phone'
import { customerSchema } from '@/validations/khata'
import { MoneyInput } from './MoneyInput'

type Values = z.infer<typeof customerSchema>

function defaults(c?: Customer): Values {
  const ob = c?.opening_balance_paise ?? 0
  return {
    title: c?.title ?? '',
    name: c?.name ?? '',
    mobile_number: c?.mobile_number ?? '',
    alternate_mobile: c?.alternate_mobile ?? '',
    email: c?.email ?? '',
    address: c?.address ?? '',
    notes: c?.notes ?? '',
    opening_balance: ob ? formatPaise(Math.abs(ob)).replace(/[₹,]/g, '') : '',
    opening_side: ob < 0 ? 'give' : 'get',
    reminder_enabled: c?.reminder_enabled ?? true,
    preferred_channel: c?.preferred_channel ?? 'WHATSAPP',
  }
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  customer?: Customer
  onSaved?: (c: Customer) => void
}) {
  const qc = useQueryClient()
  const { register, handleSubmit, control, setError, reset, watch, formState } = useForm<Values>({
    resolver: zodResolver(customerSchema),
    defaultValues: defaults(customer),
  })
  const { errors } = formState
  useEffect(() => {
    if (open) reset(defaults(customer))
  }, [open, customer, reset])

  const save = useMutation({
    mutationFn: (body: CustomerInput) => (customer ? khata.updateCustomer(customer.id, body) : khata.createCustomer(body)),
    onSuccess: (c) => {
      toast.success(customer ? 'Customer updated' : 'Customer added')
      ;['customers', 'dashboard', 'eligible'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      qc.invalidateQueries({ queryKey: ['customer', c.id] })
      qc.invalidateQueries({ queryKey: ['ledger', c.id] })
      onOpenChange(false)
      onSaved?.(c)
    },
    onError: (e) => {
      Object.entries(fieldErrors(e)).forEach(([k, m]) => setError(k as keyof Values, { message: m }))
      toast.error(errorMessage(e))
    },
  })

  const onSubmit = (v: Values) => {
    const ob = v.opening_balance ? rupeesToPaise(v.opening_balance)! : 0
    save.mutate({
      title: v.title,
      name: v.name.trim(),
      mobile_number: normalizeIndianMobile(v.mobile_number)!,
      alternate_mobile: v.alternate_mobile ? normalizeIndianMobile(v.alternate_mobile)! : '',
      email: v.email,
      address: v.address,
      notes: v.notes,
      opening_balance_paise: v.opening_side === 'give' ? -ob : ob,
      reminder_enabled: v.reminder_enabled,
      preferred_channel: v.preferred_channel,
    })
  }
  const side = watch('opening_side')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={customer ? 'Edit customer' : 'Add customer'}>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3">
            <Field label="Title" htmlFor="c-title">
              <NativeSelect id="c-title" {...register('title')}>
                <option value="">None</option>
                <option value="Mr.">Mr.</option>
                <option value="Mrs.">Mrs.</option>
                <option value="Ms.">Ms.</option>
              </NativeSelect>
            </Field>
            <Field label="Customer name" htmlFor="c-name" error={errors.name?.message}>
              <Input id="c-name" autoComplete="off" {...register('name')} aria-invalid={!!errors.name} />
            </Field>
          </div>
          <Field label="Mobile number" htmlFor="c-mobile" error={errors.mobile_number?.message}>
            <Input id="c-mobile" type="tel" inputMode="numeric" placeholder="98765 43210"
              {...register('mobile_number')} aria-invalid={!!errors.mobile_number} />
          </Field>
          <Field label="Opening balance (optional)" htmlFor="c-ob" error={errors.opening_balance?.message}
            hint="Old dues (purana hisaab) from before you started using this app.">
            <div className="flex flex-col gap-2">
              <MoneyInput id="c-ob" {...register('opening_balance')} aria-invalid={!!errors.opening_balance} />
              <Controller
                control={control}
                name="opening_side"
                render={({ field }) => (
                  <div className="grid grid-cols-2 gap-2">
                    {(['get', 'give'] as const).map((k) => (
                      <button
                        type="button"
                        key={k}
                        onClick={() => field.onChange(k)}
                        className={cn(
                          'rounded-lg border px-3 py-2 text-sm font-medium text-muted',
                          side === k && k === 'get' && 'border-danger bg-danger-soft text-danger',
                          side === k && k === 'give' && 'border-success bg-success-soft text-success',
                        )}
                      >
                        {k === 'get' ? "You'll get (Lena)" : "You'll give (Dena)"}
                      </button>
                    ))}
                  </div>
                )}
              />
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Reminder via" htmlFor="c-ch">
              <NativeSelect id="c-ch" {...register('preferred_channel')}>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="SMS">SMS</option>
              </NativeSelect>
            </Field>
            <Controller
              control={control}
              name="reminder_enabled"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 sm:mt-6">
                  <span className="text-sm">Send reminders</span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </label>
              )}
            />
          </div>
          <details className="rounded-lg border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium text-muted">More details</summary>
            <div className="mt-3 flex flex-col gap-4 pb-1">
              <Field label="Alternate mobile" htmlFor="c-alt" error={errors.alternate_mobile?.message}>
                <Input id="c-alt" type="tel" inputMode="numeric" {...register('alternate_mobile')} />
              </Field>
              <Field label="Email" htmlFor="c-email" error={errors.email?.message}>
                <Input id="c-email" type="email" inputMode="email" {...register('email')} />
              </Field>
              <Field label="Address" htmlFor="c-addr">
                <Textarea id="c-addr" rows={2} {...register('address')} />
              </Field>
              <Field label="Notes" htmlFor="c-notes">
                <Textarea id="c-notes" rows={2} {...register('notes')} />
              </Field>
            </div>
          </details>
          <div className="flex gap-2 pt-1">
            <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="flex-1" loading={save.isPending}>
              {customer ? 'Save changes' : 'Add customer'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
