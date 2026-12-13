import { occurrenceDates } from './recurring'
import { currentMonth } from './dates'
import { db } from './supabase'
import type { RecurringRule, RuleLine } from './types'

/**
 * Creates transactions for the active rules' occurrences in the given months.
 * Idempotent: the unique (recurring_rule_id, occurrence_key) constraint ignores existing rows,
 * so skipped occurrences are never regenerated. Returns how many rows were inserted.
 */
export async function materializeMonths(rules: RecurringRule[], lines: RuleLine[], months: string[]): Promise<number> {
  const rows: Record<string, unknown>[] = []
  for (const month of months) {
    if (month > currentMonth()) continue // only current and past months
    for (const rule of rules.filter((r) => r.active)) {
      const ruleLines = lines.filter((l) => l.rule_id === rule.id)
      for (const date of occurrenceDates(rule, month)) {
        for (const line of ruleLines) {
          rows.push({
            date,
            amount_cents: line.amount_cents,
            kind: line.kind,
            category_id: line.category_id,
            account_id: line.account_id,
            note: rule.name,
            income_type: line.kind === 'income' ? 'recurring' : null,
            is_payroll: line.is_payroll,
            recurring_rule_id: rule.id,
            occurrence_key: `${date}:${line.id}`,
            status: 'posted',
          })
        }
      }
    }
  }

  let inserted = 0
  for (let i = 0; i < rows.length; i += 500) {
    const { data, error } = await db()
      .from('transactions')
      .upsert(rows.slice(i, i + 500), { onConflict: 'recurring_rule_id,occurrence_key', ignoreDuplicates: true })
      .select('id')
    if (error) throw new Error(error.message)
    inserted += data?.length ?? 0
  }
  return inserted
}
