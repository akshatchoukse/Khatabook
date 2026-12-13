import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LogOut, Moon, Plus, Star, Sun, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { MoneyInput } from '@/components/khata/MoneyInput'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/contexts/AuthContext'
import { errorMessage, fieldErrors } from '@/services/api'
import { authService } from '@/services/auth'
import { khata } from '@/services/khata'
import type { Channel, Template } from '@/types'
import { formatPaise, rupeesToPaise } from '@/utils/money'
import { normalizeIndianMobile } from '@/utils/phone'
import { renderTemplate, TEMPLATE_VARIABLES, templateProblems } from '@/utils/template'
import { changePasswordSchema, mobile } from '@/validations/auth'
import { ChannelToggle } from '../reminders/ReminderSetup'

export default function SettingsPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 md:gap-6">
      <BusinessCard />
      <ReminderSettingsCard />
      <TemplatesCard />
      <PasswordCard />
      <AppCard />
    </div>
  )
}

const businessSchema = z.object({
  name: z.string().trim().min(2, 'Enter business name').max(120),
  owner_name: z.string().trim().min(2, 'Enter owner name').max(100),
  mobile_number: mobile,
  address: z.string().max(300),
})

function BusinessCard() {
  const { setBusiness } = useAuth()
  const { data } = useQuery({ queryKey: ['business'], queryFn: khata.business })
  const { register, handleSubmit, reset, setError, formState } = useForm<z.infer<typeof businessSchema>>({
    resolver: zodResolver(businessSchema),
  })
  useEffect(() => {
    if (data) reset({ name: data.name, owner_name: data.owner_name, mobile_number: data.mobile_number, address: data.address })
  }, [data, reset])
  const save = useMutation({
    mutationFn: (v: z.infer<typeof businessSchema>) =>
      khata.updateBusiness({ ...v, mobile_number: normalizeIndianMobile(v.mobile_number)! }),
    onSuccess: (b) => {
      setBusiness(b)
      toast.success('Business profile saved')
    },
    onError: (e) => {
      Object.entries(fieldErrors(e)).forEach(([k, m]) => setError(k as 'name', { message: m }))
      toast.error(errorMessage(e))
    },
  })
  const { errors } = formState
  return (
    <Card>
      <CardHeader>
        <CardTitle>Business profile</CardTitle>
        <CardDescription>Shown in reminder messages as {'{{business_name}}'} and {'{{business_mobile}}'}.</CardDescription>
      </CardHeader>
      <CardContent>
        {!data ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <form onSubmit={handleSubmit((v) => save.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
            <Field label="Business name" htmlFor="b-name" error={errors.name?.message}>
              <Input id="b-name" {...register('name')} />
            </Field>
            <Field label="Owner name" htmlFor="b-owner" error={errors.owner_name?.message}>
              <Input id="b-owner" {...register('owner_name')} />
            </Field>
            <Field label="Business mobile" htmlFor="b-mob" error={errors.mobile_number?.message}>
              <Input id="b-mob" type="tel" inputMode="numeric" {...register('mobile_number')} />
            </Field>
            <Field label="Address" htmlFor="b-addr" className="sm:col-span-2">
              <Textarea id="b-addr" rows={2} {...register('address')} />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" loading={save.isPending}>Save profile</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

function ReminderSettingsCard() {
  const qc = useQueryClient()
  const settings = useQuery({ queryKey: ['settings'], queryFn: khata.settings })
  const templates = useQuery({ queryKey: ['templates'], queryFn: khata.templates })
  const [channel, setChannel] = useState<Channel>('WHATSAPP')
  const [minAmount, setMinAmount] = useState('')
  useEffect(() => {
    if (settings.data) {
      setChannel(settings.data.default_channel)
      setMinAmount(formatPaise(settings.data.min_outstanding_paise).replace(/[₹,]/g, ''))
    }
  }, [settings.data])
  const save = useMutation({
    mutationFn: () => {
      const paise = rupeesToPaise(minAmount)
      if (!paise) throw new Error('Enter a minimum amount of at least ₹0.01')
      return khata.updateSettings({ default_channel: channel, min_outstanding_paise: paise })
    },
    onSuccess: () => {
      toast.success('Reminder settings saved')
      qc.invalidateQueries({ queryKey: ['settings'] })
      qc.invalidateQueries({ queryKey: ['eligible'] })
    },
    onError: (e) => toast.error(e instanceof Error && !('isAxiosError' in e) ? e.message : errorMessage(e)),
  })
  const setDefault = useMutation({
    mutationFn: (id: string) => khata.setDefaultTemplate(id),
    onSuccess: () => {
      toast.success('Default template updated')
      qc.invalidateQueries({ queryKey: ['templates'] })
      qc.invalidateQueries({ queryKey: ['settings'] })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reminder settings</CardTitle>
        <CardDescription>
          Turn reminders off for a single customer from their Edit screen. Nothing is ever sent automatically.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!settings.data ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <>
            <Field label="Default channel">
              <ChannelToggle value={channel} onChange={setChannel} />
            </Field>
            <Field label="Default template" htmlFor="def-tpl">
              <NativeSelect
                id="def-tpl"
                value={templates.data?.templates.find((t) => t.is_default)?.id ?? ''}
                onChange={(e) => setDefault.mutate(e.target.value)}
              >
                {templates.data?.templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Remind only if due is at least" htmlFor="min-amt">
              <MoneyInput id="min-amt" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} className="h-10 text-base" />
            </Field>
            <div>
              <Button onClick={() => save.mutate()} loading={save.isPending}>Save reminder settings</Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function TemplatesCard() {
  const qc = useQueryClient()
  const { business } = useAuth()
  const { data } = useQuery({ queryKey: ['templates'], queryFn: khata.templates })
  const [editing, setEditing] = useState<Template | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Template | null>(null)
  const del = useMutation({
    mutationFn: (t: Template) => khata.deleteTemplate(t.id),
    onSuccess: () => {
      toast.success('Template deleted')
      qc.invalidateQueries({ queryKey: ['templates'] })
      setDeleting(null)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Message templates</CardTitle>
          <CardDescription>Hindi or English. Variables are filled in per customer.</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={() => setEditing('new')}>
          <Plus /> New
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!data ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          data.templates.map((t) => (
            <div key={t.id} className="rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <p className="font-medium">{t.name}</p>
                <Badge>{t.language === 'hi' ? 'Hindi' : 'English'}</Badge>
                {t.is_default && (
                  <Badge variant="primary"><Star className="size-3" /> Default</Badge>
                )}
                <div className="ml-auto flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(t)}>Edit</Button>
                  {!t.is_default && (
                    <Button size="icon" variant="ghost" className="size-8 text-danger" onClick={() => setDeleting(t)}
                      aria-label={`Delete ${t.name}`}>
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </div>
              <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-muted">
                {renderTemplate(t.body, {
                  title: 'Mr.',
                  customer_name: 'Ramesh Kumar',
                  balance_paise: 450000,
                  business_name: business?.name ?? '',
                  business_mobile: business?.mobile_number ?? '',
                  due_date: '15-01-2027',
                })}
              </p>
            </div>
          ))
        )}
      </CardContent>
      <TemplateDialog template={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete "${deleting?.name}"?`}
        description="This template will be removed. Past reminders are not affected."
        confirmLabel="Delete"
        danger
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </Card>
  )
}

function TemplateDialog({ template, onClose }: { template: Template | 'new' | null; onClose: () => void }) {
  const qc = useQueryClient()
  const { business } = useAuth()
  const [name, setName] = useState('')
  const [language, setLanguage] = useState<'hi' | 'en'>('en')
  const [body, setBody] = useState('')
  useEffect(() => {
    if (template === 'new') {
      setName('')
      setLanguage('en')
      setBody('{{greeting}} {{title}} {{customer_name}},\n\nYour pending amount with {{business_name}} is ₹{{outstanding_amount}}. Kindly make the payment at your earliest convenience.\n\nThank you!\n{{business_name}}')
    } else if (template) {
      setName(template.name)
      setLanguage(template.language)
      setBody(template.body)
    }
  }, [template])
  const problem = templateProblems(body)
  const save = useMutation({
    mutationFn: () =>
      template === 'new'
        ? khata.createTemplate({ name: name.trim(), language, body })
        : khata.updateTemplate((template as Template).id, { name: name.trim(), language, body }),
    onSuccess: () => {
      toast.success('Template saved')
      qc.invalidateQueries({ queryKey: ['templates'] })
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  return (
    <Dialog open={!!template} onOpenChange={(v) => !v && onClose()}>
      <DialogContent title={template === 'new' ? 'New template' : 'Edit template'}>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Field label="Name" htmlFor="tp-name">
              <Input id="tp-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            </Field>
            <Field label="Language" htmlFor="tp-lang">
              <NativeSelect id="tp-lang" value={language} onChange={(e) => setLanguage(e.target.value as 'hi' | 'en')}>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
              </NativeSelect>
            </Field>
          </div>
          <Field label="Message" htmlFor="tp-body" error={problem ?? undefined}>
            <Textarea id="tp-body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-1">
            {TEMPLATE_VARIABLES.map((v) => (
              <button key={v} type="button" onClick={() => setBody((b) => `${b}{{${v}}}`)}
                className="rounded-full border px-2 py-0.5 text-xs text-muted hover:bg-subtle">
                {`{{${v}}}`}
              </button>
            ))}
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Preview</p>
            <p className="whitespace-pre-wrap rounded-lg bg-subtle p-3 text-sm">
              {renderTemplate(body, {
                title: 'Mr.',
                  customer_name: 'Ramesh Kumar',
                balance_paise: 450000,
                business_name: business?.name ?? '',
                business_mobile: business?.mobile_number ?? '',
                due_date: '15-01-2027',
              })}
            </p>
          </div>
          <Button disabled={!!problem || name.trim().length < 2} loading={save.isPending} onClick={() => save.mutate()}>
            Save template
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function PasswordCard() {
  const { signIn } = useAuth()
  const { register, handleSubmit, reset, setError, formState } = useForm<z.infer<typeof changePasswordSchema>>({
    resolver: zodResolver(changePasswordSchema),
  })
  const { errors, isSubmitting } = formState
  const onSubmit = async (v: z.infer<typeof changePasswordSchema>) => {
    try {
      signIn(await authService.changePassword(v.current_password, v.new_password))
      toast.success('Password changed. Other devices have been logged out.')
      reset({ current_password: '', new_password: '', confirm: '' })
    } catch (e) {
      Object.entries(fieldErrors(e)).forEach(([k, m]) => setError(k as 'current_password', { message: m }))
      toast.error(errorMessage(e))
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Change password</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-3" noValidate>
          <Field label="Current" htmlFor="pw-cur" error={errors.current_password?.message}>
            <Input id="pw-cur" type="password" autoComplete="current-password" {...register('current_password')} />
          </Field>
          <Field label="New" htmlFor="pw-new" error={errors.new_password?.message}>
            <Input id="pw-new" type="password" autoComplete="new-password" {...register('new_password')} />
          </Field>
          <Field label="Confirm new" htmlFor="pw-conf" error={errors.confirm?.message}>
            <Input id="pw-conf" type="password" autoComplete="new-password" {...register('confirm')} />
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" variant="outline" loading={isSubmitting}>Update password</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function AppCard() {
  const { signOut, user } = useAuth()
  const navigate = useNavigate()
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const toggle = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('dk-theme', next ? 'dark' : 'light')
    khata.updateSettings({ theme: next ? 'dark' : 'light' }).catch(() => undefined)
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>App</CardTitle>
        <CardDescription>Currency INR · Time zone Asia/Kolkata · Dates DD-MM-YYYY</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={toggle}>
          {dark ? <Sun /> : <Moon />} {dark ? 'Light' : 'Dark'} theme
        </Button>
        <Button
          variant="outline"
          className="text-danger"
          onClick={async () => {
            await signOut()
            navigate('/login')
          }}
        >
          <LogOut /> Log out ({user?.mobile_number})
        </Button>
      </CardContent>
    </Card>
  )
}
