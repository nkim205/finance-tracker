import { daysBetween, shiftDays } from './dates'
import type { PlannedExpense, Transaction } from './types'

export interface RunwayInput {
  startingBalance: number // liquid balance on `startDate` (the fixed starting point)
  startDate: string
  paycheckDate: string
  monthlyLiving: number // estimated living costs per month (cents)
  planned: Pick<PlannedExpense, 'date' | 'amount_cents' | 'paid'>[]
  target: number
}

export interface RunwayResult {
  days: number // startDate -> paycheckDate
  dailyLiving: number
  livingTotal: number
  plannedTotal: number // every item, paid or not
  plannedPaid: number
  plannedUnpaid: number
  projected: number
  safeToSpend: number // projected - target
  series: { date: string; balance: number }[]
}

/** Living cost per day: monthly estimate * 12 / 365. */
export const dailyLiving = (monthly: number) => (monthly * 12) / 365

/**
 * Projected leftover on the paycheck date =
 *   starting balance - ALL planned items (paid or not) - living cost from the start date to the paycheck date.
 * The balance is a fixed starting point, so paying for an item never "removes" it from the projection.
 */
export function projectRunway(i: RunwayInput): RunwayResult {
  const days = Math.max(0, daysBetween(i.startDate, i.paycheckDate))
  const daily = dailyLiving(i.monthlyLiving)
  const plannedPaid = i.planned.filter((p) => p.paid).reduce((s, p) => s + p.amount_cents, 0)
  const plannedTotal = i.planned.reduce((s, p) => s + p.amount_cents, 0)
  const livingTotal = Math.round(daily * days)
  const projected = i.startingBalance - plannedTotal - livingTotal

  const series: { date: string; balance: number }[] = []
  for (let d = 0; d <= days; d++) {
    const date = shiftDays(i.startDate, d)
    // items dated before the start are treated as due on day 0
    const due = i.planned
      .filter((p) => (p.date < i.startDate ? d === 0 : p.date <= date))
      .reduce((s, p) => s + p.amount_cents, 0)
    series.push({ date, balance: Math.round(i.startingBalance - daily * d - due) })
  }
  return {
    days, dailyLiving: daily, livingTotal, plannedTotal, plannedPaid, plannedUnpaid: plannedTotal - plannedPaid,
    projected, safeToSpend: projected - i.target, series,
  }
}

export interface RunwayActuals {
  actualSpent: number
  expectedLiving: number
  paidPlanned: number
  expected: number
  variance: number // expected - actual: positive = under plan
}

/** Actual expenses since the runway start vs elapsed living estimate + paid planned items. */
export function runwayActuals(args: {
  txs: Transaction[]
  startDate: string
  today: string
  monthlyLiving: number
  planned: Pick<PlannedExpense, 'amount_cents' | 'paid'>[]
}): RunwayActuals {
  const actualSpent = args.txs
    .filter((t) => t.status === 'posted' && t.kind === 'expense' && t.date >= args.startDate && t.date <= args.today)
    .reduce((s, t) => s + t.amount_cents, 0)
  const elapsed = Math.max(0, daysBetween(args.startDate, args.today))
  const expectedLiving = Math.round(dailyLiving(args.monthlyLiving) * elapsed)
  const paidPlanned = args.planned.filter((p) => p.paid).reduce((s, p) => s + p.amount_cents, 0)
  const expected = expectedLiving + paidPlanned
  return { actualSpent, expectedLiving, paidPlanned, expected, variance: expected - actualSpent }
}
