import { describe, expect, it } from 'vitest'
import { computeFund, contributionsInMonth, signedAmount, unassigned } from './funds'
import type { FundEntry } from './types'

let n = 0
const e = (type: FundEntry['type'], amount_cents: number, date = '2027-01-01'): FundEntry => ({
  id: String(++n), fund_id: 'f', date, amount_cents, type, note: null,
})

describe('computeFund', () => {
  it('tracks principal and interest', () => {
    const f = computeFund([e('contribution', 100000), e('interest', 2000, '2027-02-01')])
    expect(f).toMatchObject({ principal: 100000, interest: 2000, balance: 102000, contributed: 100000 })
  })

  it('splits withdrawals proportionally', () => {
    // $1000 principal + $100 interest (1/11 interest); withdraw $110 -> $10 from interest, $100 from principal
    const f = computeFund([e('contribution', 100000), e('interest', 10000, '2027-02-01'), e('withdrawal', -11000, '2027-03-01')])
    expect(f.interest).toBe(9000)
    expect(f.principal).toBe(90000)
    expect(f.balance).toBe(99000)
    expect(f.withdrawn).toBe(11000)
  })

  it('takes all from principal when there is no interest', () => {
    const f = computeFund([e('contribution', 50000), e('withdrawal', -20000, '2027-01-02')])
    expect(f).toMatchObject({ principal: 30000, interest: 0 })
  })

  it('takes all from principal when interest is negative', () => {
    const f = computeFund([e('contribution', 50000), e('interest', -1000, '2027-01-02'), e('withdrawal', -10000, '2027-01-03')])
    expect(f).toMatchObject({ principal: 40000, interest: -1000 })
  })

  it('handles repeated fill and drain, ending at zero', () => {
    const f = computeFund([
      e('contribution', 10000, '2027-01-01'), e('interest', 1000, '2027-01-15'),
      e('withdrawal', -5500, '2027-01-20'), e('contribution', 10000, '2027-02-01'),
      e('withdrawal', -15500, '2027-02-10'),
    ])
    expect(f.balance).toBe(0)
    expect(f.principal + f.interest).toBe(0)
  })

  it('applies adjustments to principal and sorts by date', () => {
    const f = computeFund([e('withdrawal', -500, '2027-01-05'), e('contribution', 1000, '2027-01-01'), e('adjustment', -100, '2027-01-06')])
    expect(f.principal).toBe(400)
  })
})

describe('helpers', () => {
  it('contributions in month', () => {
    expect(contributionsInMonth([e('contribution', 100, '2027-02-03'), e('contribution', 50, '2027-03-03'), e('interest', 9, '2027-02-03')], '2027-02-01')).toBe(100)
  })
  it('unassigned', () => expect(unassigned(10500, [6000, 4000])).toBe(500))
  it('signedAmount', () => {
    expect(signedAmount('withdrawal', 500)).toBe(-500)
    expect(signedAmount('contribution', -500)).toBe(500)
    expect(signedAmount('adjustment', -500)).toBe(-500)
    expect(signedAmount('interest', 500)).toBe(500)
  })
})
