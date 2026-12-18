import { describe, expect, it } from 'vitest'
import { projectRunway, runwayActuals } from './runway'
import type { Transaction } from './types'

describe('projectRunway', () => {
  const input = {
    startingBalance: 2_250_000,
    startDate: '2027-01-01',
    paycheckDate: '2027-02-05', // 35 days
    monthlyLiving: 300_000,
    planned: [
      { date: '2027-01-10', amount_cents: 400_000, paid: false },
      { date: '2027-01-20', amount_cents: 100_000, paid: true },
    ],
    target: 500_000,
  }

  it('subtracts every planned item (paid or not) and prorated living cost', () => {
    const r = projectRunway(input)
    expect(r.days).toBe(35)
    expect(r.plannedTotal).toBe(500_000)
    expect(r.plannedPaid).toBe(100_000)
    expect(r.plannedUnpaid).toBe(400_000)
    expect(r.livingTotal).toBe(Math.round(((300_000 * 12) / 365) * 35))
    expect(r.projected).toBe(2_250_000 - 500_000 - r.livingTotal)
    expect(r.safeToSpend).toBe(r.projected - 500_000)
  })

  it('marking an item paid does not change the projection', () => {
    const unpaid = projectRunway({ ...input, planned: [{ date: '2027-01-10', amount_cents: 400_000, paid: false }] })
    const paid = projectRunway({ ...input, planned: [{ date: '2027-01-10', amount_cents: 400_000, paid: true }] })
    expect(paid.projected).toBe(unpaid.projected)
  })

  it('adding an item lowers the projected leftover by its amount', () => {
    const before = projectRunway(input)
    const after = projectRunway({ ...input, planned: [...input.planned, { date: '2027-01-15', amount_cents: 25_000, paid: true }] })
    expect(before.projected - after.projected).toBe(25_000)
  })

  it('a negative item (gift/refund) raises the projected leftover and lowers the items total', () => {
    const before = projectRunway(input)
    const after = projectRunway({ ...input, planned: [...input.planned, { date: '2027-01-15', amount_cents: -30_000, paid: false }] })
    expect(after.projected - before.projected).toBe(30_000)
    expect(after.plannedTotal).toBe(before.plannedTotal - 30_000)
    expect(after.series.at(-1)!.balance - before.series.at(-1)!.balance).toBe(30_000)
  })

  it('series runs start..paycheck and ends near the projection', () => {
    const r = projectRunway(input)
    expect(r.series).toHaveLength(36)
    expect(r.series[0].balance).toBe(2_250_000)
    expect(Math.abs(r.series.at(-1)!.balance - r.projected)).toBeLessThanOrEqual(1)
  })

  it('does not go negative on days when the paycheck already passed', () => {
    const r = projectRunway({ ...input, paycheckDate: '2026-12-01' })
    expect(r.days).toBe(0)
    expect(r.series).toHaveLength(1)
  })
})

describe('runwayActuals', () => {
  it('compares actual expenses with elapsed living + paid planned', () => {
    const t = (date: string, amount_cents: number, kind: Transaction['kind'] = 'expense'): Transaction => ({
      id: date + amount_cents, date, amount_cents, kind, category_id: null, account_id: null, note: null,
      income_type: null, is_payroll: false, recurring_rule_id: null, occurrence_key: null, status: 'posted',
    })
    const r = runwayActuals({
      txs: [t('2027-01-05', 10_000), t('2026-12-01', 99_999), t('2027-01-06', 5_000, 'income')],
      startDate: '2027-01-01', today: '2027-01-11', monthlyLiving: 365_000 / 12 * 1, planned: [{ amount_cents: 7_000, paid: true }, { amount_cents: 9_000, paid: false }],
    })
    expect(r.actualSpent).toBe(10_000)
    expect(r.paidPlanned).toBe(7_000)
    expect(r.expectedLiving).toBe(Math.round((365_000 / 365) * 10))
    expect(r.variance).toBe(r.expected - 10_000)
  })
})
