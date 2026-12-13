import { describe, expect, it } from 'vitest'
import { extraPaycheck, suggestSplit } from './extraPaycheck'
import type { ExtraAllocation, Transaction } from './types'

let n = 0
const pay = (date: string, amount_cents = 100000, extra: Partial<Transaction> = {}): Transaction => ({
  id: String(++n), date, amount_cents, kind: 'income', category_id: null, account_id: null, note: null,
  income_type: 'recurring', is_payroll: true, recurring_rule_id: null, occurrence_key: null, status: 'posted', ...extra,
})

describe('extraPaycheck', () => {
  it('has no extra with two paychecks', () => {
    const r = extraPaycheck([pay('2027-02-05'), pay('2027-02-19')], [])
    expect(r.extraTotal).toBe(0)
  })

  it('treats the third paycheck date as extra, even with multiple lines per date', () => {
    const txs = [
      pay('2027-04-02'), pay('2027-04-16'), pay('2027-04-30', 100000),
      pay('2027-04-30', 5000, { is_payroll: true }),
      pay('2027-04-30', 99999, { kind: 'savings' }), // payroll savings line is not income
    ]
    const r = extraPaycheck(txs, [{ amount_cents: 40000 } as ExtraAllocation])
    expect(r.extraDates).toEqual(['2027-04-30'])
    expect(r.extraTotal).toBe(105000)
    expect(r.unallocated).toBe(65000)
  })

  it('ignores non-payroll and skipped income', () => {
    const r = extraPaycheck([pay('2027-04-02'), pay('2027-04-16'), pay('2027-04-30', 1, { status: 'skipped' }), pay('2027-04-20', 1, { is_payroll: false })], [])
    expect(r.extraTotal).toBe(0)
  })
})

describe('suggestSplit', () => {
  it('rows sum to the total when percents reach 100', () => {
    const rows = suggestSplit(100001, [
      { label: 'Personal', fund_id: null, percent: 33 },
      { label: 'Car fund', fund_id: 'f', percent: 33 },
      { label: 'Stocks', fund_id: null, percent: 34 },
    ])
    expect(rows.reduce((s, r) => s + r.amount_cents, 0)).toBe(100001)
  })
  it('leaves remainder unallocated when percents are under 100', () => {
    const rows = suggestSplit(1000, [{ label: 'A', fund_id: null, percent: 50 }])
    expect(rows[0].amount_cents).toBe(500)
  })
})
