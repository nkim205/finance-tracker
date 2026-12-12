import { useMemo } from 'react'
import { useAccounts, usePlanned, useSettings, useSnapshots } from './data'
import { latestSnapshots } from './networth'
import { projectRunway, type RunwayResult } from './runway'
import { today } from './dates'

export interface RunwayView {
  result: RunwayResult
  startingBalance: number
  asOf: string
  hasSnapshots: boolean
}

/** Runway projection from the latest snapshots of accounts flagged `include_in_runway`. Null until a paycheck date is set. */
export function useRunway(): RunwayView | null {
  const { settings } = useSettings()
  const accounts = useAccounts().data
  const snaps = useSnapshots().data
  const planned = usePlanned().data

  return useMemo(() => {
    if (!settings?.first_paycheck_date) return null
    const latest = latestSnapshots(snaps)
    let startingBalance = 0
    let asOf = ''
    for (const a of accounts) {
      const s = latest.get(a.id)
      if (!a.include_in_runway || a.archived || !s) continue
      startingBalance += a.is_asset ? s.balance_cents : -s.balance_cents
      if (s.date > asOf) asOf = s.date
    }
    const hasSnapshots = asOf !== ''
    const result = projectRunway({
      startingBalance,
      asOf: asOf || today(),
      paycheckDate: settings.first_paycheck_date,
      monthlyLiving: settings.runway_monthly_living_cents,
      planned,
      target: settings.runway_target_cents,
    })
    return { result, startingBalance, asOf: asOf || today(), hasSnapshots }
  }, [settings, accounts, snaps, planned])
}
