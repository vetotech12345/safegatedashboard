// Money helpers: exact paise conversion and the shared formatter.
import { describe, expect, it } from 'vitest'
import { formatMoney, formatPaise, fromPaise, isAmount, sumPaise, toPaise } from './money'

describe('integer paise', () => {
  it.each([
    ['0', 0], ['0.1', 10], ['0.10', 10], ['2500', 250000], ['2500.5', 250050], ['1234.56', 123456], ['-3.07', -307], [' 42.00 ', 4200],
  ])('toPaise(%s) = %d', (text, paise) => {
    expect(toPaise(text)).toBe(paise)
  })

  it('rejects anything that is not a 2-decimal amount', () => {
    for (const bad of ['', 'abc', '1.234', '1,000', '1e3', '.5']) expect(() => toPaise(bad)).toThrow()
  })

  it('round-trips and adds exactly where floats would not', () => {
    expect(0.1 + 0.2).not.toBe(0.3) // the reason for all this
    expect(fromPaise(toPaise('0.10') + toPaise('0.20'))).toBe('0.30')
    expect(sumPaise([{ amount: '4350.00', currency: 'INR' }, { amount: '500.00', currency: 'INR' }, null, { amount: '0.05', currency: 'INR' }])).toBe(485005)
    expect(fromPaise(5)).toBe('0.05')
    expect(fromPaise(-307)).toBe('-3.07')
    expect(() => fromPaise(1.5)).toThrow()
  })

  it('validates form input and formats with the one shared formatter', () => {
    expect(isAmount('2500')).toBe(true)
    expect(isAmount('2500.5')).toBe(true)
    expect(isAmount('2500.555')).toBe(false)
    expect(isAmount('-5')).toBe(false)
    expect(formatPaise(485005)).toBe(formatMoney({ amount: '4850.05', currency: 'INR' }))
    expect(formatPaise(485005)).toBe('₹4,850.05')
  })
})
