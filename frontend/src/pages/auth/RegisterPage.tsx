import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { useAuth } from '@/contexts/AuthContext'
import { errorMessage, fieldErrors } from '@/services/api'
import { authService } from '@/services/auth'
import { registerSchema } from '@/validations/auth'

type Values = z.infer<typeof registerSchema>

export default function RegisterPage() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const { register, handleSubmit, setError, formState } = useForm<Values>({ resolver: zodResolver(registerSchema) })
  const { errors, isSubmitting } = formState

  const onSubmit = async (v: Values) => {
    try {
      signIn(await authService.register(v))
      toast.success('Account created. Welcome!')
      navigate('/', { replace: true })
    } catch (e) {
      Object.entries(fieldErrors(e)).forEach(([k, m]) => setError(k as keyof Values, { message: m }))
      toast.error(errorMessage(e))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Create your khata</CardTitle>
        <CardDescription>Set up your shop in under a minute.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <Field label="Your name" htmlFor="name" error={errors.name?.message}>
            <Input id="name" autoComplete="name" {...register('name')} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Shop / business name" htmlFor="business_name" error={errors.business_name?.message}>
            <Input id="business_name" autoComplete="organization" {...register('business_name')}
              aria-invalid={!!errors.business_name} />
          </Field>
          <Field label="Mobile number" htmlFor="mobile" error={errors.mobile_number?.message}
            hint="You'll log in with this number.">
            <Input id="mobile" type="tel" inputMode="numeric" autoComplete="tel" placeholder="98765 43210"
              {...register('mobile_number')} aria-invalid={!!errors.mobile_number} />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password?.message}
            hint="At least 8 characters with letters and numbers.">
            <Input id="password" type="password" autoComplete="new-password" {...register('password')}
              aria-invalid={!!errors.password} />
          </Field>
          <Button type="submit" size="lg" loading={isSubmitting}>Create account</Button>
          <p className="text-center text-sm text-muted">
            Already registered? <Link to="/login" className="font-medium text-primary hover:underline">Log in</Link>
          </p>
        </form>
      </CardContent>
    </Card>
  )
}
