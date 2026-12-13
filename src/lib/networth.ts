import type { Account, Snapshot } from './types'

/** Latest snapshot per account on or before `asOf` (default: latest overall). */
export function latestSnapshots(snaps: Snapshot[], asOf?: string): Map<string, Snapshot> {
  const m = new Map<string, Snapshot>()
  for (const s of snaps) {
    if (asOf && s.date > asOf) continue
    const cur = m.get(s.account_id)
    if (!cur || s.date > cur.date) m.set(s.account_id, s)
  }
  return m
}

/** Net worth = assets - liabilities, using the latest snapshot per account carried forward. */
export function netWorthAt(snaps: Snapshot[], accounts: Account[], asOf?: string): number {
  const latest = latestSnapshots(snaps, asOf)
  let total = 0
  for (const a of accounts) {
    const s = latest.get(a.id)
    if (s) total += a.is_asset ? s.balance_cents : -s.balance_cents
  }
  return total
}

/** One point per distinct snapshot date. */
export function netWorthSeries(snaps: Snapshot[], accounts: Account[]) {
  const dates = [...new Set(snaps.map((s) => s.date))].sort()
  return dates.map((date) => ({ date, netWorth: netWorthAt(snaps, accounts, date) }))
}
