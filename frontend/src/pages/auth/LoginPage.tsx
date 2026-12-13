import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/label'
import { useAuth } from '@/contexts/AuthContext'
import { errorMessage } from '@/services/api'
import { authService } from '@/services/auth'
import { loginSchema } from '@/validations/auth'

type Values = z.infer<typeof loginSchema>

export default function LoginPage() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(loginSchema) })
  const { errors, isSubmitting } = formState

  const onSubmit = async (v: Values) => {
    try {
      signIn(await authService.login(v.mobile_number, v.password))
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Welcome back</CardTitle>
        <CardDescription>Log in to manage your khata.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <Field label="Mobile number" htmlFor="mobile" error={errors.mobile_number?.message}>
            <Input id="mobile" type="tel" inputMode="numeric" autoComplete="tel" placeholder="98765 43210"
              {...register('mobile_number')} aria-invalid={!!errors.mobile_number} />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="current-password" {...register('password')}
              aria-invalid={!!errors.password} />
          </Field>
          <Button type="submit" size="lg" loading={isSubmitting}>Log in</Button>
          <p className="text-center text-sm text-muted">
            New here? <Link to="/register" className="font-medium text-primary hover:underline">Create an account</Link>
          </p>
        </form>
      </CardContent>
    </Card>
  )
}
