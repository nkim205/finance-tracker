import { describe, expect, it } from 'vitest'
import { monthlySeries, spendingByCategory, summarize, topExpenses } from './stats'
import type { Transaction } from './types'

let n = 0
const tx = (p: Partial<Transaction>): Transaction => ({
  id: String(++n), date: '2027-02-10', amount_cents: 100, kind: 'expense', category_id: null, account_id: null,
  note: null, income_type: null, is_payroll: false, recurring_rule_id: null, occurrence_key: null, status: 'posted', ...p,
})

describe('summarize', () => {
  const txs = [
    tx({ kind: 'income', amount_cents: 500000, income_type: 'recurring', is_payroll: true }),
    tx({ kind: 'savings', amount_cents: 50000, is_payroll: true }),
    tx({ kind: 'savings', amount_cents: 20000 }),
    tx({ kind: 'expense', amount_cents: 100000 }),
    tx({ kind: 'income', amount_cents: 30000, income_type: 'bonus' }),
    tx({ kind: 'income', amount_cents: 10000, income_type: 'other' }),
    tx({ kind: 'transfer', amount_cents: 999999 }),
    tx({ kind: 'expense', amount_cents: 77777, status: 'skipped' }),
  ]

  it('income includes payroll savings; ignores transfers and skipped', () => {
    const s = summarize(txs)
    expect(s.payrollSavings).toBe(50000)
    expect(s.income).toBe(500000 + 30000 + 10000 + 50000)
    expect(s.spending).toBe(100000)
    expect(s.savings).toBe(70000)
    expect(s.savingsRate).toBeCloseTo(70000 / 590000)
    expect(s.bonus).toBe(30000)
    expect(s.other).toBe(10000)
  })

  it('excludes one-time income when asked; null income_type counts as recurring', () => {
    const s = summarize([...txs, tx({ kind: 'income', amount_cents: 1000, income_type: null })], { excludeOneTime: true })
    expect(s.income).toBe(500000 + 1000 + 50000)
    expect(s.bonus).toBe(30000)
  })

  it('savings rate is null with no income', () => {
    expect(summarize([tx({ kind: 'expense' })]).savingsRate).toBeNull()
  })
})

describe('other stats', () => {
  it('groups spending by category with uncategorized as empty key', () => {
    const m = spendingByCategory([tx({ category_id: 'a' }), tx({ category_id: 'a' }), tx({})])
    expect(m.get('a')).toBe(200)
    expect(m.get('')).toBe(100)
  })

  it('top expenses sorted desc', () => {
    const top = topExpenses([tx({ amount_cents: 5 }), tx({ amount_cents: 50 }), tx({ amount_cents: 20 })], 2)
    expect(top.map((t) => t.amount_cents)).toEqual([50, 20])
  })

  it('monthly series buckets by month', () => {
    const s = monthlySeries(
      [tx({ date: '2027-01-05', amount_cents: 10 }), tx({ date: '2027-02-05', amount_cents: 20 })],
      ['2027-01-01', '2027-02-01'],
    )
    expect(s.map((x) => x.spending)).toEqual([10, 20])
  })
})
