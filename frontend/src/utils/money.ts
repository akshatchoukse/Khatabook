/** All amounts travel as integer paise. These helpers only format / parse at the UI edge. */
const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 })

export function formatPaise(paise: number, opts: { sign?: boolean } = {}): string {
  const negative = paise < 0
  const abs = Math.abs(paise)
  const rupees = Math.floor(abs / 100)
  const rem = abs % 100
  const body = inr.format(rupees) + (rem ? '.' + String(rem).padStart(2, '0') : '')
  const prefix = negative ? '-' : opts.sign && paise > 0 ? '+' : ''
  return `${prefix}₹${body}`
}

/** Amount text in the reminder message (no ₹ symbol, the template has it). */
export function paiseToPlain(paise: number): string {
  return formatPaise(paise).replace('₹', '')
}

/** Parse a user-entered rupee string ("1,250.50") into integer paise without float math. */
export function rupeesToPaise(input: string): number | null {
  const cleaned = input.replace(/[,\s₹]/g, '')
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(cleaned)
  if (!m) return null
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
}
