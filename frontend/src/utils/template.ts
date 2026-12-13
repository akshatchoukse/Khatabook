import { paiseToPlain } from './money'

export const TEMPLATE_VARIABLES = [
  'greeting',
  'title',
  'customer_name',
  'outstanding_amount',
  'business_name',
  'business_mobile',
  'due_date',
] as const
const TOKEN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g

/** Time-of-day greeting in India time. Mirrors apps/messages/render.py. */
export function greeting(now = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(now),
  )
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  if (hour >= 17 && hour < 21) return 'Good evening'
  return 'Good night'
}

/** Client-side preview only; the server renders the real message text. */
export function renderTemplate(
  body: string,
  v: {
    customer_name: string
    title?: string
    balance_paise: number
    business_name: string
    business_mobile: string
    due_date?: string
    now?: Date
  },
): string {
  const values: Record<string, string> = {
    greeting: greeting(v.now),
    title: v.title ?? '',
    customer_name: v.customer_name,
    outstanding_amount: paiseToPlain(v.balance_paise),
    business_name: v.business_name,
    business_mobile: /^\d{10}$/.test(v.business_mobile) ? `+91 ${v.business_mobile.slice(0, 5)} ${v.business_mobile.slice(5)}` : v.business_mobile,
    due_date: v.due_date ?? '',
  }
  return body
    .replace(TOKEN, (_, k: string) => values[k] ?? '')
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
}

export function templateProblems(body: string): string | null {
  if (!body.trim()) return 'Message cannot be empty'
  if (body.length > 1000) return 'Message must be under 1000 characters'
  const unknown = [...body.matchAll(TOKEN)].map((m) => m[1]).filter((k) => !(TEMPLATE_VARIABLES as readonly string[]).includes(k))
  if (unknown.length) return `Unknown variable: {{${unknown[0]}}}`
  if ((body.match(/\{\{/g) ?? []).length !== (body.match(/\}\}/g) ?? []).length) return 'A {{variable}} is not closed'
  return null
}

export const usesDueDate = (body: string) => /\{\{\s*due_date\s*\}\}/.test(body)
