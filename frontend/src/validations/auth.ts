import { z } from 'zod'
import { normalizeIndianMobile } from '@/utils/phone'

export const mobile = z
  .string()
  .trim()
  .refine((v) => normalizeIndianMobile(v) !== null, 'Enter a valid 10-digit mobile number')

export const password = z
  .string()
  .min(8, 'At least 8 characters')
  .max(128)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Use a mix of letters and numbers')

export const loginSchema = z.object({
  mobile_number: mobile,
  password: z.string().min(1, 'Enter your password'),
})

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  business_name: z.string().trim().min(2, 'Enter your shop / business name').max(120),
  mobile_number: mobile,
  password,
})

export const changePasswordSchema = z
  .object({ current_password: z.string().min(1, 'Required'), new_password: password, confirm: z.string() })
  .refine((v) => v.new_password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })
