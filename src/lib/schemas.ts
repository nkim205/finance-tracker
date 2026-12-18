import { z } from 'zod'
import { toCents } from './money'

/** Form flow: parse dollar strings with `toCents`, build an object, then `safeParse` and show the first error. */
export function firstError(result: { success: boolean; error?: z.ZodError }): string | null {
  return result.success ? null : (result.error?.issues[0]?.message ?? 'Invalid input')
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a valid date')
const money = (msg = 'Enter a valid amount') => z.number({ message: msg }).int(msg)
const positive = (msg = 'Amount must be greater than 0') => money().refine((n) => n > 0, msg)
/** Signed amount: negative values are refunds, gifts, cash on hand, etc. Zero is rejected. */
const nonZero = (msg = 'Amount cannot be 0') => money().refine((n) => n !== 0, msg)
const id = z.string().min(1)
const optId = z.string().nullable()
const optCents = z.number().int().nonnegative().nullable()

export const transactionSchema = z.object({
  date,
  amount_cents: nonZero(),
  kind: z.enum(['expense', 'income', 'savings', 'transfer']),
  category_id: optId,
  account_id: optId,
  note: z.string().trim().nullable(),
  income_type: z.enum(['recurring', 'bonus', 'other']).nullable(),
  is_payroll: z.boolean(),
})

export const accountSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  type: z.enum(['checking', 'hysa', 'brokerage', 'retirement', 'hsa', 'credit_card', 'loan', 'other']),
  is_asset: z.boolean(),
  include_in_runway: z.boolean(),
})

export const ruleSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required'),
    frequency: z.enum(['monthly', 'semimonthly', 'biweekly']),
    day_of_month: z.number().int().min(1).max(31).nullable(),
    day_of_month_2: z.number().int().min(1).max(31).nullable(),
    anchor_date: date.nullable(),
    start_date: date,
    end_date: date.nullable(),
    lines: z
      .array(
        z.object({
          id,
          amount_cents: positive('Each line needs an amount greater than 0'),
          kind: z.enum(['expense', 'income', 'savings']),
          category_id: optId,
          account_id: optId,
          is_payroll: z.boolean(),
        }),
      )
      .min(1, 'Add at least one line'),
  })
  .superRefine((r, ctx) => {
    if (r.frequency === 'monthly' && !r.day_of_month)
      ctx.addIssue({ code: 'custom', message: 'Pick a day of the month' })
    if (r.frequency === 'semimonthly' && (!r.day_of_month || !r.day_of_month_2))
      ctx.addIssue({ code: 'custom', message: 'Pick both days of the month' })
    if (r.frequency === 'biweekly' && !r.anchor_date)
      ctx.addIssue({ code: 'custom', message: 'Pick an anchor date (a past or future payday)' })
    if (r.end_date && r.end_date < r.start_date)
      ctx.addIssue({ code: 'custom', message: 'End date is before start date' })
  })

export const fundSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  account_id: optId,
  category_id: optId,
  target_cents: optCents,
  monthly_goal_cents: optCents,
})

export const fundEntrySchema = z.object({
  fund_id: id,
  date,
  type: z.enum(['contribution', 'withdrawal', 'interest', 'adjustment']),
  amount_cents: money().refine((n) => n !== 0, 'Amount cannot be 0'),
  note: z.string().trim().nullable(),
})

export const snapshotSchema = z.object({
  account_id: id,
  date,
  balance_cents: money('Enter a valid balance'),
})

export const plannedSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  date,
  amount_cents: nonZero(),
  category_id: optId,
})

export const categorySchema = z.object({ name: z.string().trim().min(1, 'Name is required') })

export const settingsSchema = z.object({
  first_paycheck_date: date.nullable(),
  runway_start_date: date.nullable(),
  runway_target_cents: z.number().int().nonnegative('Target must be 0 or more'),
  runway_monthly_living_cents: z.number().int().nonnegative('Living cost must be 0 or more'),
})

/** Dollar string -> cents, or null if empty/invalid. Re-exported so forms import from one place. */
export const centsOrNull = (s: string): number | null => (s.trim() === '' ? null : toCents(s))
