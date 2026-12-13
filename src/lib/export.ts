import { selectAll } from './supabase'

export const TABLES = [
  'accounts', 'categories', 'transactions', 'recurring_rules', 'recurring_rule_lines', 'budgets',
  'funds', 'fund_entries', 'account_snapshots', 'planned_expenses', 'extra_allocations',
] as const

type Row = Record<string, unknown>

const cell = (v: unknown) => {
  const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: Row[]): string {
  if (rows.length === 0) return ''
  const cols = Object.keys(rows[0])
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n')
}

export async function exportAll(): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {}
  for (const t of TABLES) out[t] = await selectAll<Row>(t)
  return out
}

/** CSV for one table; transactions also get resolved category and account names. */
export async function exportTableCsv(table: (typeof TABLES)[number]): Promise<string> {
  let rows = await selectAll<Row>(table)
  if (table === 'transactions') {
    const cats = new Map((await selectAll<Row>('categories')).map((c) => [c.id, c.name]))
    const accs = new Map((await selectAll<Row>('accounts')).map((a) => [a.id, a.name]))
    rows = rows.map((r) => ({ ...r, category_name: cats.get(r.category_id) ?? '', account_name: accs.get(r.account_id) ?? '' }))
  }
  return toCsv(rows)
}

export function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
