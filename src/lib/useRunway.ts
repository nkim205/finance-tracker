import { useMemo } from 'react'
import { useAccounts, usePlanned, useSettings, useSnapshots } from './data'
import { latestSnapshots } from './networth'
import { projectRunway, type RunwayResult } from './runway'
import { today } from './dates'

export interface RunwayView {
  result: RunwayResult
  startingBalance: number
  startDate: string
  latestBalance: number // most recent recorded liquid balance, for comparison
  latestDate: string
  hasSnapshots: boolean
}

/**
 * Runway projection. The starting balance is the liquid balance (accounts flagged `include_in_runway`)
 * on the tracking start date, taken from snapshots; it stays fixed while you add items.
 * Null until a paycheck date is set.
 */
export function useRunway(): RunwayView | null {
  const { settings } = useSettings()
  const accounts = useAccounts().data
  const snaps = useSnapshots().data
  const planned = usePlanned().data

  return useMemo(() => {
    if (!settings?.first_paycheck_date) return null
    const liquid = accounts.filter((a) => a.include_in_runway && !a.archived)
    const latest = latestSnapshots(snaps)
    const signed = (a: (typeof liquid)[number], cents: number) => (a.is_asset ? cents : -cents)

    // default the start date to the newest recorded liquid balance
    let latestDate = ''
    let latestBalance = 0
    for (const a of liquid) {
      const s = latest.get(a.id)
      if (!s) continue
      latestBalance += signed(a, s.balance_cents)
      if (s.date > latestDate) latestDate = s.date
    }
    const startDate = settings.runway_start_date || latestDate || today()

    // balance on the start date: latest snapshot on/before it, else the earliest one after it
    const onOrBefore = latestSnapshots(snaps, startDate)
    let startingBalance = 0
    for (const a of liquid) {
      const s = onOrBefore.get(a.id)
        ?? snaps.filter((x) => x.account_id === a.id).sort((x, y) => x.date.localeCompare(y.date))[0]
      if (s) startingBalance += signed(a, s.balance_cents)
    }

    const result = projectRunway({
      startingBalance,
      startDate,
      paycheckDate: settings.first_paycheck_date,
      monthlyLiving: settings.runway_monthly_living_cents,
      planned,
      target: settings.runway_target_cents,
    })
    return { result, startingBalance, startDate, latestBalance, latestDate, hasSnapshots: latestDate !== '' }
  }, [settings, accounts, snaps, planned])
}
