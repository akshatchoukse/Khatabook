import { paiseToPlain } from './money'

export const TEMPLATE_VARIABLES = ['customer_name', 'outstanding_amount', 'business_name', 'business_mobile', 'due_date'] as const
const TOKEN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g

/** Client-side preview only; the server renders the real message text. Mirrors apps/messages/render.py. */
export function renderTemplate(
  body: string,
  v: { customer_name: string; balance_paise: number; business_name: string; business_mobile: string; due_date?: string },
): string {
  const values: Record<string, string> = {
    customer_name: v.customer_name,
    outstanding_amount: paiseToPlain(v.balance_paise),
    business_name: v.business_name,
    business_mobile: v.business_mobile,
    due_date: v.due_date ?? '',
  }
  return body.replace(TOKEN, (_, k: string) => values[k] ?? '')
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
