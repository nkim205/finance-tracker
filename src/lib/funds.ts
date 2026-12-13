import { monthOf } from './dates'
import type { FundEntry } from './types'

export interface FundBalance {
  principal: number
  interest: number
  balance: number
  contributed: number
  withdrawn: number
}

/**
 * Walks entries in date order and tracks principal vs interest.
 * - contribution: adds to principal
 * - interest: adds to interest (negative = loss)
 * - adjustment: signed correction to principal
 * - withdrawal: split proportionally between principal and interest by the current mix.
 *   If interest is not positive, the whole withdrawal comes from principal.
 */
export function computeFund(entries: FundEntry[]): FundBalance {
  const sorted = [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.created_at ?? '').localeCompare(b.created_at ?? ''),
  )
  let principal = 0, interest = 0, contributed = 0, withdrawn = 0

  for (const e of sorted) {
    if (e.type === 'contribution') {
      principal += e.amount_cents
      contributed += e.amount_cents
    } else if (e.type === 'interest') {
      interest += e.amount_cents
    } else if (e.type === 'adjustment') {
      principal += e.amount_cents
    } else {
      const w = Math.abs(e.amount_cents)
      const total = principal + interest
      const fromInterest =
        interest > 0 && total > 0 ? Math.min(interest, Math.round((w * interest) / total)) : 0
      interest -= fromInterest
      principal -= w - fromInterest
      withdrawn += w
    }
  }
  return { principal, interest, balance: principal + interest, contributed, withdrawn }
}

export function contributionsInMonth(entries: FundEntry[], month: string): number {
  return entries
    .filter((e) => e.type === 'contribution' && monthOf(e.date) === month)
    .reduce((s, e) => s + e.amount_cents, 0)
}

/** Real account balance not yet assigned to any fund (e.g. interest nobody has recorded yet). */
export function unassigned(realBalance: number, fundBalances: number[]): number {
  return realBalance - fundBalances.reduce((s, b) => s + b, 0)
}

/** Sign an entry the way the form describes it: withdrawal is negated, adjustment is as entered. */
export function signedAmount(type: FundEntry['type'], cents: number): number {
  return type === 'withdrawal' ? -Math.abs(cents) : type === 'adjustment' ? cents : Math.abs(cents)
}
