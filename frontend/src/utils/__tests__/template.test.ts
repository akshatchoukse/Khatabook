import { greeting, renderTemplate, templateProblems, usesDueDate } from '../template'

const vals = { customer_name: 'Ravi', balance_paise: 450000, business_name: 'Sharma Kirana', business_mobile: '9876543210' }

describe('template rendering', () => {
  it('fills the default Hindi template like the server does', () => {
    const body = 'Namaste {{customer_name}} ji,\nAapka total pending udhaar ₹{{outstanding_amount}} hai.'
    expect(renderTemplate(body, vals)).toBe('Namaste Ravi ji,\nAapka total pending udhaar ₹4,500 hai.')
  })
  it('flags unknown variables and unclosed braces', () => {
    expect(templateProblems('Hi {{phone}}')).toMatch(/Unknown variable/)
    expect(templateProblems('Hi {{customer_name')).toMatch(/not closed/)
    expect(templateProblems('  ')).toMatch(/empty/)
    expect(templateProblems('Hi {{ customer_name }}')).toBeNull()
  })
  it('detects due_date usage', () => {
    expect(usesDueDate('pay by {{due_date}}')).toBe(true)
    expect(usesDueDate('pay soon')).toBe(false)
  })
})

describe('greeting and title', () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 13, h, 0) - 330 * 60000) // h o'clock IST
  it('picks the greeting by India time', () => {
    expect([6, 13, 18, 23, 2].map((h) => greeting(at(h)))).toEqual([
      'Good morning',
      'Good afternoon',
      'Good evening',
      'Good night',
      'Good night',
    ])
  })
  it('drops the extra space when there is no title', () => {
    const body = '{{greeting}} {{title}} {{customer_name}},'
    expect(renderTemplate(body, { ...vals, title: 'Mrs.', now: at(9) })).toBe('Good morning Mrs. Ravi,')
    expect(renderTemplate(body, { ...vals, now: at(15) })).toBe('Good afternoon Ravi,')
  })
})
