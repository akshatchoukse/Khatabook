const TZ = 'Asia/Kolkata'

export function formatDate(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' })
    .formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value
  return `${get('day')}-${get('month')}-${get('year')}`
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const time = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso),
  )
  return `${formatDate(iso)}, ${time}`
}

/** YYYY-MM-DD for <input type=date>, in IST. */
export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}

export function daysAgoISO(days: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() - days * 86400000))
}
