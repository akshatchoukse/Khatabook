import { z } from 'zod'
import { normalizeIndianMobile } from '@/utils/phone'
import { rupeesToPaise } from '@/utils/money'
import { mobile } from './auth'

const rupees = (label: string, allowZero = false) =>
  z
    .string()
    .trim()
    .refine((v) => {
      const p = rupeesToPaise(v)
      return p !== null && (allowZero || p > 0)
    }, `Enter a valid ${label}`)

export const customerSchema = z.object({
  title: z.enum(['', 'Mr.', 'Mrs.', 'Ms.']),
  name: z.string().trim().min(1, 'Enter customer name').max(100),
  mobile_number: mobile,
  alternate_mobile: z
    .string()
    .trim()
    .refine((v) => !v || normalizeIndianMobile(v) !== null, 'Enter a valid 10-digit mobile number'),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]),
  address: z.string().max(300),
  notes: z.string().max(500),
  opening_balance: z.string().trim().refine((v) => !v || rupeesToPaise(v) !== null, 'Enter a valid amount'),
  opening_side: z.enum(['get', 'give']),
  reminder_enabled: z.boolean(),
  preferred_channel: z.enum(['WHATSAPP', 'SMS']),
})

export const transactionSchema = z.object({
  amount: rupees('amount'),
  description: z.string().max(200),
  transaction_date: z.string().min(1, 'Pick a date'),
  payment_method: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'OTHER']),
  reference_number: z.string().max(60),
})
