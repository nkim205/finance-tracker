import { addDays, addMonths, endOfMonth, format, getDaysInMonth, parseISO } from 'date-fns'

/** All dates are 'yyyy-MM-dd' strings; months are the first of the month ('yyyy-MM-01'). */
export const fmt = (d: Date) => format(d, 'yyyy-MM-dd')
export const today = () => fmt(new Date())
export const monthOf = (date: string) => date.slice(0, 7) + '-01'
export const currentMonth = () => monthOf(today())
export const shiftMonth = (month: string, n: number) => fmt(addMonths(parseISO(month), n))
export const shiftDays = (date: string, n: number) => fmt(addDays(parseISO(date), n))
export const monthEnd = (month: string) => fmt(endOfMonth(parseISO(month)))
export const monthLabel = (month: string) => format(parseISO(month), 'MMMM yyyy')
export const shortMonthLabel = (month: string) => format(parseISO(month), "MMM ''yy")
export const dayLabel = (date: string) => format(parseISO(date), 'EEE, MMM d')
export const longDate = (date: string) => format(parseISO(date), 'MMM d, yyyy')

/** The n months ending at (and including) `month`, oldest first. */
export function monthsEndingAt(month: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => shiftMonth(month, i - (n - 1)))
}

/** Day of month clamped to the month's length (31 means "last day"). */
export function dateInMonth(month: string, day: number): string {
  const clamped = Math.min(day, getDaysInMonth(parseISO(month)))
  return `${month.slice(0, 8)}${String(clamped).padStart(2, '0')}`
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86_400_000)
}
