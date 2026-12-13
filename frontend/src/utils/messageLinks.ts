import { normalizeIndianMobile } from './phone'

export type Channel = 'SMS' | 'WHATSAPP'

/**
 * iOS Messages: `sms:+91XXXXXXXXXX&body=...` (iOS reads `&body=`; Android reads `?body=`).
 * We detect iOS and pick the right separator.
 */
export function smsLink(mobile: string, message: string, isIOS = detectIOS()): string | null {
  const n = normalizeIndianMobile(mobile)
  if (!n) return null
  const sep = isIOS ? '&' : '?'
  return `sms:+91${n}${sep}body=${encodeURIComponent(message)}`
}

/** WhatsApp click-to-chat. Number must be country code + number, digits only. */
export function whatsappLink(mobile: string, message: string): string | null {
  const n = normalizeIndianMobile(mobile)
  if (!n) return null
  return `https://wa.me/91${n}?text=${encodeURIComponent(message)}`
}

export function messageLink(channel: Channel, mobile: string, message: string): string | null {
  return channel === 'SMS' ? smsLink(mobile, message) : whatsappLink(mobile, message)
}

export function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}
