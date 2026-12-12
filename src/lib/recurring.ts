import { monthEnd, dateInMonth, daysBetween, shiftDays, monthOf, shiftMonth } from './dates'
import type { RecurringRule } from './types'

type RuleDates = Pick<
  RecurringRule,
  'frequency' | 'day_of_month' | 'day_of_month_2' | 'anchor_date' | 'start_date' | 'end_date'
>

/**
 * Dates (yyyy-MM-dd) on which `rule` occurs in `month` (yyyy-MM-01), sorted.
 * Days past the end of the month are clamped to the last day.
 */
export function occurrenceDates(rule: RuleDates, month: string): string[] {
  let dates: string[] = []

  if (rule.frequency === 'monthly' && rule.day_of_month) {
    dates = [dateInMonth(month, rule.day_of_month)]
  } else if (rule.frequency === 'semimonthly' && rule.day_of_month && rule.day_of_month_2) {
    dates = [...new Set([dateInMonth(month, rule.day_of_month), dateInMonth(month, rule.day_of_month_2)])]
  } else if (rule.frequency === 'biweekly' && rule.anchor_date) {
    const last = monthEnd(month)
    // first date in the month that is a multiple of 14 days from the anchor
    const offset = daysBetween(rule.anchor_date, month)
    let d = shiftDays(month, ((14 - (offset % 14)) % 14 + 14) % 14)
    while (d <= last) {
      dates.push(d)
      d = shiftDays(d, 14)
    }
  }

  return dates
    .filter((d) => d >= rule.start_date && (!rule.end_date || d <= rule.end_date))
    .sort()
}

/** Months to backfill when a rule is saved: start month .. current month, at most `cap` (most recent). */
export function backfillMonths(startDate: string, thisMonth: string, cap = 36): string[] {
  const months: string[] = []
  for (let m = monthOf(startDate); m <= thisMonth && months.length < 1000; m = shiftMonth(m, 1)) months.push(m)
  return months.slice(-cap)
}
