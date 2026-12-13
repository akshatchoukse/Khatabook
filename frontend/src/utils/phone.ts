/** Returns a 10-digit Indian mobile number, or null. Mirrors backend utils/phone.py. */
export function normalizeIndianMobile(value: string): string | null {
  let digits = value.replace(/\D+/g, '')
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  return /^[6-9]\d{9}$/.test(digits) ? digits : null
}

export function formatMobile(mobile10: string): string {
  return mobile10.length === 10 ? `+91 ${mobile10.slice(0, 5)} ${mobile10.slice(5)}` : mobile10
}
