import { daysBetween, shiftDays } from './dates'
import type { PlannedExpense, Transaction } from './types'

export interface RunwayInput {
  startingBalance: number // liquid balance as of `asOf`
  asOf: string // date of the balance (latest snapshot)
  paycheckDate: string
  monthlyLiving: number // estimated living costs per month (cents)
  planned: Pick<PlannedExpense, 'date' | 'amount_cents' | 'paid'>[]
  target: number
}

export interface RunwayResult {
  daysLeft: number
  dailyLiving: number
  remainingLiving: number
  plannedUnpaid: number
  projected: number
  safeToSpend: number // projected - target
  series: { date: string; balance: number }[]
}

/** Living cost per day: monthly estimate * 12 / 365. */
export const dailyLiving = (monthly: number) => (monthly * 12) / 365

/**
 * Projected leftover on the paycheck date =
 *   balance - unpaid planned items - living cost prorated from `asOf` to the paycheck date.
 */
export function projectRunway(i: RunwayInput): RunwayResult {
  const daysLeft = Math.max(0, daysBetween(i.asOf, i.paycheckDate))
  const daily = dailyLiving(i.monthlyLiving)
  const unpaid = i.planned.filter((p) => !p.paid)
  const plannedUnpaid = unpaid.reduce((s, p) => s + p.amount_cents, 0)
  const remainingLiving = Math.round(daily * daysLeft)
  const projected = i.startingBalance - plannedUnpaid - remainingLiving

  const series: { date: string; balance: number }[] = []
  for (let d = 0; d <= daysLeft; d++) {
    const date = shiftDays(i.asOf, d)
    // unpaid items dated before asOf are treated as due immediately
    const due = unpaid
      .filter((p) => (p.date < i.asOf ? d === 0 : p.date <= date))
      .reduce((s, p) => s + p.amount_cents, 0)
    series.push({ date, balance: Math.round(i.startingBalance - daily * d - due) })
  }
  return { daysLeft, dailyLiving: daily, remainingLiving, plannedUnpaid, projected, safeToSpend: projected - i.target, series }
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
