import { smsLink, whatsappLink } from '../messageLinks'
import { formatPaise, rupeesToPaise } from '../money'
import { normalizeIndianMobile } from '../phone'

describe('phone normalisation', () => {
  it.each([
    ['+91 98765 43210', '9876543210'],
    ['09876543210', '9876543210'],
    ['919876543210', '9876543210'],
    ['(987) 654-3210', '9876543210'],
  ])('%s -> %s', (input, out) => expect(normalizeIndianMobile(input)).toBe(out))
  it.each(['12345', '5876543210', '98765432101', ''])('rejects %s', (v) => expect(normalizeIndianMobile(v)).toBeNull())
})

describe('message links', () => {
  const msg = 'Namaste Ravi ji,\nAapka total pending udhaar ₹4,500 hai.'
  it('builds an iOS sms link with &body and the right number', () => {
    const url = smsLink('98765 43210', msg, true)!
    expect(url.startsWith('sms:+919876543210&body=')).toBe(true)
    expect(decodeURIComponent(url.split('body=')[1])).toBe(msg)
  })
  it('uses ?body on non-iOS', () => {
    expect(smsLink('9876543210', 'hi', false)).toBe('sms:+919876543210?body=hi')
  })
  it('builds a wa.me link with country code and encoded text', () => {
    const url = whatsappLink('+91-98765-43210', msg)!
    expect(url.startsWith('https://wa.me/919876543210?text=')).toBe(true)
    expect(decodeURIComponent(url.split('text=')[1])).toBe(msg)
  })
  it('returns null for invalid numbers', () => {
    expect(whatsappLink('123', msg)).toBeNull()
    expect(smsLink('123', msg)).toBeNull()
  })
})

describe('money', () => {
  it('formats paise in Indian grouping', () => {
    expect(formatPaise(12500000)).toBe('₹1,25,000')
    expect(formatPaise(450050)).toBe('₹4,500.50')
    expect(formatPaise(-1000)).toBe('-₹10')
  })
  it('parses rupees to paise without floats', () => {
    expect(rupeesToPaise('1,250.5')).toBe(125050)
    expect(rupeesToPaise('0.1')).toBe(10)
    expect(rupeesToPaise('abc')).toBeNull()
    expect(rupeesToPaise('1.234')).toBeNull()
  })
})
