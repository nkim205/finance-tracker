import { describe, expect, it } from 'vitest'
import { buffer } from './plan'
import { formatCents, toCents } from './money'
import { netWorthAt, netWorthSeries } from './networth'
import type { Account, Snapshot } from './types'

describe('money', () => {
  it('parses dollars to cents', () => {
    expect(toCents('12.34')).toBe(1234)
    expect(toCents('$1,234.5')).toBe(123450)
    expect(toCents('0.29')).toBe(29)
    expect(toCents('1.005')).toBe(101)
    expect(toCents('')).toBeNull()
    expect(toCents('abc')).toBeNull()
    expect(toCents('1.2.3')).toBeNull()
  })
  it('formats cents', () => {
    expect(formatCents(123456)).toBe('$1,234.56')
    expect(formatCents(-500, { whole: true })).toBe('-$5')
  })
})

describe('plan buffer', () => {
  it('matches the budget sheet: 5436 - 4970 = 466', () => {
    const targets = [1550, 225, 750, 125, 125, 75, 20, 700, 250, 200, 500, 450].map((d) => d * 100)
    expect(buffer(543_600, targets)).toBe(46_600)
  })
})

describe('net worth', () => {
  const acc = (id: string, is_asset: boolean): Account => ({ id, name: id, type: 'checking', is_asset, include_in_runway: false, archived: false })
  const snap = (account_id: string, date: string, balance_cents: number): Snapshot => ({ id: account_id + date, account_id, date, balance_cents })
  const accounts = [acc('a', true), acc('b', true), acc('c', false)]
  const snaps = [snap('a', '2027-01-01', 1000), snap('c', '2027-01-01', 300), snap('a', '2027-02-01', 1500), snap('b', '2027-02-01', 200)]

  it('carries the latest snapshot forward; liabilities subtract', () => {
    expect(netWorthAt(snaps, accounts, '2027-01-15')).toBe(700)
    expect(netWorthAt(snaps, accounts)).toBe(1500 + 200 - 300)
  })
  it('series has one point per snapshot date', () => {
    expect(netWorthSeries(snaps, accounts)).toEqual([
      { date: '2027-01-01', netWorth: 700 },
      { date: '2027-02-01', netWorth: 1400 },
    ])
  })
})
