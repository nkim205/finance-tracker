import { describe, expect, it } from 'vitest'
import { backfillMonths, occurrenceDates } from './recurring'

const base = { day_of_month: null, day_of_month_2: null, anchor_date: null, start_date: '2020-01-01', end_date: null }

describe('occurrenceDates', () => {
  it('monthly clamps to the last day (Feb, non-leap and leap)', () => {
    const rule = { ...base, frequency: 'monthly' as const, day_of_month: 31 }
    expect(occurrenceDates(rule, '2027-02-01')).toEqual(['2027-02-28'])
    expect(occurrenceDates(rule, '2028-02-01')).toEqual(['2028-02-29'])
    expect(occurrenceDates(rule, '2027-04-01')).toEqual(['2027-04-30'])
  })

  it('semimonthly uses two days and clamps', () => {
    const rule = { ...base, frequency: 'semimonthly' as const, day_of_month: 15, day_of_month_2: 31 }
    expect(occurrenceDates(rule, '2027-01-01')).toEqual(['2027-01-15', '2027-01-31'])
    expect(occurrenceDates(rule, '2027-02-01')).toEqual(['2027-02-15', '2027-02-28'])
  })

  it('semimonthly collapses when both days clamp to the same date', () => {
    const rule = { ...base, frequency: 'semimonthly' as const, day_of_month: 30, day_of_month_2: 31 }
    expect(occurrenceDates(rule, '2027-02-01')).toEqual(['2027-02-28'])
  })

  it('biweekly steps 14 days from the anchor, with 3-occurrence months', () => {
    const rule = { ...base, frequency: 'biweekly' as const, anchor_date: '2027-02-05' }
    expect(occurrenceDates(rule, '2027-02-01')).toEqual(['2027-02-05', '2027-02-19'])
    expect(occurrenceDates(rule, '2027-03-01')).toEqual(['2027-03-05', '2027-03-19'])
    expect(occurrenceDates(rule, '2027-04-01')).toEqual(['2027-04-02', '2027-04-16', '2027-04-30'])
    expect(occurrenceDates(rule, '2027-07-01')).toEqual(['2027-07-09', '2027-07-23'])
  })

  it('biweekly works for months before the anchor', () => {
    const rule = { ...base, frequency: 'biweekly' as const, anchor_date: '2027-02-05' }
    expect(occurrenceDates(rule, '2027-01-01')).toEqual(['2027-01-08', '2027-01-22'])
  })

  it('respects start_date and end_date', () => {
    const rule = {
      ...base, frequency: 'biweekly' as const, anchor_date: '2027-04-02',
      start_date: '2027-04-10', end_date: '2027-04-20',
    }
    expect(occurrenceDates(rule, '2027-04-01')).toEqual(['2027-04-16'])
    expect(occurrenceDates(rule, '2027-05-01')).toEqual([])
  })
})

describe('backfillMonths', () => {
  it('lists months from start to current', () => {
    expect(backfillMonths('2027-01-20', '2027-03-01')).toEqual(['2027-01-01', '2027-02-01', '2027-03-01'])
  })
  it('caps at 36 months, keeping the most recent', () => {
    const months = backfillMonths('2015-01-01', '2027-03-01')
    expect(months).toHaveLength(36)
    expect(months.at(-1)).toBe('2027-03-01')
  })
})
