import type { ExtraAllocation, SplitRow, Transaction } from './types'

export interface ExtraPaycheckInfo {
  paycheckDates: string[]
  extraDates: string[]
  extraTotal: number
  allocated: number
  unallocated: number
}

/**
 * An "extra" paycheck is any payroll income date beyond the 2nd in the month.
 * `monthTxs` should be the transactions of a single month.
 */
export function extraPaycheck(monthTxs: Transaction[], allocations: ExtraAllocation[]): ExtraPaycheckInfo {
  const byDate = new Map<string, number>()
  for (const t of monthTxs) {
    if (t.status !== 'posted' || t.kind !== 'income' || !t.is_payroll) continue
    byDate.set(t.date, (byDate.get(t.date) ?? 0) + t.amount_cents)
  }
  const paycheckDates = [...byDate.keys()].sort()
  const extraDates = paycheckDates.slice(2)
  const extraTotal = extraDates.reduce((s, d) => s + (byDate.get(d) ?? 0), 0)
  const allocated = allocations.reduce((s, a) => s + a.amount_cents, 0)
  return { paycheckDates, extraDates, extraTotal, allocated, unallocated: extraTotal - allocated }
}

/** Splits `total` by percent; the last row absorbs rounding so rows always sum to `total`. */
export function suggestSplit(total: number, split: SplitRow[]) {
  let used = 0
  return split.map((row, i) => {
    const isLast = i === split.length - 1
    const share = isLast && split.reduce((s, r) => s + r.percent, 0) >= 100
      ? total - used
      : Math.round((total * row.percent) / 100)
    used += share
    return { label: row.label, fund_id: row.fund_id, amount_cents: share }
  })
}
