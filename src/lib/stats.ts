import { monthOf } from './dates'
import type { Transaction } from './types'

/**
 * Only posted transactions count; transfers are ignored everywhere.
 * Income = income transactions + payroll savings (401k/HSA deducted before net pay is deposited),
 * so that income - spending - savings stays consistent.
 */
export interface Summary {
  income: number
  incomeTransactions: number
  payrollSavings: number
  spending: number
  savings: number
  savingsRate: number | null
  bonus: number
  other: number
}

const isOneTime = (t: Transaction) => t.income_type === 'bonus' || t.income_type === 'other'

export function summarize(txs: Transaction[], opts: { excludeOneTime?: boolean } = {}): Summary {
  let incomeTransactions = 0, payrollSavings = 0, spending = 0, savings = 0, bonus = 0, other = 0
  for (const t of txs) {
    if (t.status !== 'posted') continue
    if (t.kind === 'expense') spending += t.amount_cents
    else if (t.kind === 'savings') {
      savings += t.amount_cents
      if (t.is_payroll) payrollSavings += t.amount_cents
    } else if (t.kind === 'income') {
      if (t.income_type === 'bonus') bonus += t.amount_cents
      if (t.income_type === 'other') other += t.amount_cents
      if (opts.excludeOneTime && isOneTime(t)) continue
      incomeTransactions += t.amount_cents
    }
  }
  const income = incomeTransactions + payrollSavings
  return {
    income, incomeTransactions, payrollSavings, spending, savings,
    savingsRate: income > 0 ? savings / income : null,
    bonus, other,
  }
}

export const inMonth = (txs: Transaction[], month: string) => txs.filter((t) => monthOf(t.date) === month)

/** Posted expense totals by category id ('' = uncategorized). */
export function spendingByCategory(txs: Transaction[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of txs) {
    if (t.status !== 'posted' || t.kind !== 'expense') continue
    const k = t.category_id ?? ''
    m.set(k, (m.get(k) ?? 0) + t.amount_cents)
  }
  return m
}

/** Posted savings totals by category id. */
export function savingsByCategory(txs: Transaction[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of txs) {
    if (t.status !== 'posted' || t.kind !== 'savings') continue
    const k = t.category_id ?? ''
    m.set(k, (m.get(k) ?? 0) + t.amount_cents)
  }
  return m
}

export function topExpenses(txs: Transaction[], n = 5): Transaction[] {
  return txs
    .filter((t) => t.status === 'posted' && t.kind === 'expense' && t.amount_cents > 0) // refunds aren't "biggest expenses"
    .sort((a, b) => b.amount_cents - a.amount_cents)
    .slice(0, n)
}

export function monthlySeries(txs: Transaction[], months: string[], opts: { excludeOneTime?: boolean } = {}) {
  return months.map((month) => {
    const s = summarize(inMonth(txs, month), opts)
    return { month, income: s.income, spending: s.spending, savings: s.savings }
  })
}
