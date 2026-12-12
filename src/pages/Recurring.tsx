import { useState } from 'react'
import { Badge, Empty, Field, kindAccent, Modal, MonthPicker, PageHeader, Segmented } from '../components/ui'
import { useAccounts, useCategories, useMutate, useRuleLines, useRules, useTransactions } from '../lib/data'
import { check, db, selectAll } from '../lib/supabase'
import { centsToInput, formatCents, toCents } from '../lib/money'
import { firstError, ruleSchema } from '../lib/schemas'
import { backfillMonths } from '../lib/recurring'
import { materializeMonths } from '../lib/materialize'
import { currentMonth, dayLabel, monthEnd, monthOf, today } from '../lib/dates'
import { useMonth } from '../lib/month'
import type { CategoryKind, Frequency, RecurringRule, RuleLine, Transaction } from '../lib/types'

const dayOptions = Array.from({ length: 31 }, (_, i) => i + 1)
const dayText = (d: number) => (d === 31 ? 'Last day' : `Day ${d}`)

function describe(r: RecurringRule) {
  if (r.frequency === 'monthly') return `Monthly on ${dayText(r.day_of_month ?? 1).toLowerCase()}`
  if (r.frequency === 'semimonthly') return `Twice a month: ${dayText(r.day_of_month ?? 1).toLowerCase()} and ${dayText(r.day_of_month_2 ?? 15).toLowerCase()}`
  return `Every 2 weeks (anchor ${r.anchor_date})`
}

export default function Recurring() {
  const [tab, setTab] = useState<'month' | 'rules'>('month')
  return (
    <div className="space-y-4">
      <PageHeader
        title="Recurring" icon="🔁" subtitle="Things that repeat: paychecks, rent, subscriptions"
        help={
          <>
            <p>A <b>rule</b> describes something that repeats. The app creates the matching transactions for you each month, so you never type your paycheck or rent by hand.</p>
            <ul>
              <li><b>Rules tab</b>: create and manage rules. A rule can have several <b>lines</b>; a paycheck is one rule with net pay (income) plus 401(k) and HSA (savings) lines. Use <b>Add paycheck lines</b> to start.</li>
              <li><b>This month tab</b>: the occurrences created this month. <b>Exclude</b> one (say you skipped a paycheck) and it will never come back; <b>Restore</b> undoes it.</li>
              <li><b>Pause</b> stops new occurrences until you resume. <b>End</b> stops them from today. <b>Delete</b> removes the rule but keeps its past transactions.</li>
              <li>Edits only affect occurrences not created yet.</li>
              <li>Biweekly rules use an <b>anchor date</b> (any real payday) and repeat every 14 days, so some months have a 3rd paycheck: your <b>extra paycheck</b>.</li>
            </ul>
          </>
        }
      >
        {tab === 'month' && <MonthPicker />}
      </PageHeader>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'month', label: '📅 This month' }, { value: 'rules', label: '📋 Rules' }]} />
      {tab === 'month' ? <ThisMonth /> : <Rules />}
    </div>
  )
}

function ThisMonth() {
  const { month } = useMonth()
  const rules = useRules().data
  const txs = useTransactions(month, monthEnd(month)).data.filter((t) => t.recurring_rule_id)

  const setStatus = useMutate(async (v: { ruleId: string; date: string; status: 'posted' | 'skipped' }) =>
    check(await db().from('transactions').update({ status: v.status }).eq('recurring_rule_id', v.ruleId).eq('date', v.date)))

  if (txs.length === 0) return <Empty>Nothing generated this month yet. Create a rule on the Rules tab and it will show up here.</Empty>

  return (
    <>
      {rules.filter((r) => txs.some((t) => t.recurring_rule_id === r.id)).map((r) => {
        const mine = txs.filter((t) => t.recurring_rule_id === r.id)
        const dates = [...new Set(mine.map((t) => t.date))].sort()
        return (
          <section key={r.id} className="card">
            <h2 className="mb-2 font-semibold">{r.name}</h2>
            <ul className="divide-y divide-slate-100">
              {dates.map((d) => {
                const group: Transaction[] = mine.filter((t) => t.date === d)
                const skipped = group.every((t) => t.status === 'skipped')
                return (
                  <li key={d} className={`flex items-center justify-between gap-2 py-2 ${skipped ? 'opacity-50' : ''}`}>
                    <div className="min-w-0 text-sm">
                      <div className={`font-medium ${skipped ? 'line-through' : ''}`}>{dayLabel(d)}</div>
                      <div className="text-xs text-slate-500">{group.map((t) => `${t.kind} ${formatCents(t.amount_cents)}`).join(' · ')}</div>
                    </div>
                    <button className="btn" onClick={() => setStatus.mutate({ ruleId: r.id, date: d, status: skipped ? 'posted' : 'skipped' })}>
                      {skipped ? 'Restore' : 'Exclude'}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </>
  )
}

function Rules() {
  const rules = useRules().data
  const lines = useRuleLines().data
  const [editing, setEditing] = useState<RecurringRule | 'new' | null>(null)

  const patch = useMutate(async (v: { id: string; patch: Record<string, unknown> }) =>
    check(await db().from('recurring_rules').update(v.patch).eq('id', v.id)))
  const remove = useMutate(async (id: string) => check(await db().from('recurring_rules').delete().eq('id', id)), 'Rule deleted')

  return (
    <>
      <button className="btn-primary" onClick={() => setEditing('new')}>+ New rule</button>
      {rules.length === 0 && <Empty>No rules yet. Start with your paycheck: click "+ New rule", pick Biweekly, then "Add paycheck lines".</Empty>}
      {rules.map((r) => (
        <section key={r.id} className={`card space-y-2 border-l-4 border-l-violet-500 ${!r.active || (r.end_date && r.end_date < today()) ? 'opacity-70' : ''}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 font-semibold">
                {r.name}
                {!r.active && <Badge color="amber">paused</Badge>}
                {r.end_date && r.end_date < today() && <Badge color="slate">ended</Badge>}
              </div>
              <div className="text-xs text-slate-500">
                {describe(r)} · from {r.start_date}{r.end_date ? ` to ${r.end_date}` : ''}
                {!r.active && ' · paused'}
              </div>
            </div>
          </div>
          <ul className="text-sm text-slate-700">
            {lines.filter((l) => l.rule_id === r.id).map((l) => (
              <li key={l.id} className="flex items-center gap-2">
                <Badge color={kindAccent[l.kind]}>{l.kind}</Badge> {formatCents(l.amount_cents)}{l.is_payroll && <Badge color="sky">payroll</Badge>}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => setEditing(r)}>Edit</button>
            <button className="btn" onClick={() => patch.mutate({ id: r.id, patch: { active: !r.active } })}>{r.active ? 'Pause' : 'Resume'}</button>
            <button className="btn" onClick={() => window.confirm('End this rule today? No occurrences after today will be generated.') && patch.mutate({ id: r.id, patch: { end_date: today() } })}>End</button>
            <button className="btn-danger" onClick={() => window.confirm('Delete this rule? Its existing transactions are kept.') && remove.mutate(r.id)}>Delete</button>
          </div>
        </section>
      ))}
      {editing && <RuleForm rule={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
    </>
  )
}

interface LineDraft { id: string; amount: string; kind: CategoryKind; category_id: string | null; account_id: string | null; is_payroll: boolean }

function RuleForm({ rule, onDone }: { rule?: RecurringRule; onDone: () => void }) {
  const categories = useCategories().data.filter((c) => !c.archived)
  const accounts = useAccounts().data.filter((a) => !a.archived)
  const existingLines = useRuleLines().data.filter((l) => l.rule_id === rule?.id)

  const [name, setName] = useState(rule?.name ?? '')
  const [frequency, setFrequency] = useState<Frequency>(rule?.frequency ?? 'monthly')
  const [day1, setDay1] = useState(rule?.day_of_month ?? 1)
  const [day2, setDay2] = useState(rule?.day_of_month_2 ?? 15)
  const [anchor, setAnchor] = useState(rule?.anchor_date ?? '')
  const [start, setStart] = useState(rule?.start_date ?? today())
  const [end, setEnd] = useState(rule?.end_date ?? '')
  const [lines, setLines] = useState<LineDraft[]>(
    existingLines.map((l: RuleLine) => ({ ...l, amount: centsToInput(l.amount_cents) })),
  )
  const [error, setError] = useState<string | null>(null)

  const patchLine = (i: number, p: Partial<LineDraft>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)))
  const newLine = (p: Partial<LineDraft> = {}): LineDraft => ({
    id: crypto.randomUUID(), amount: '', kind: 'expense', category_id: null, account_id: null, is_payroll: false, ...p,
  })
  const catId = (kind: CategoryKind, name: string) => categories.find((c) => c.kind === kind && c.name === name)?.id ?? null

  function addPaycheckLines() {
    setLines([
      ...lines,
      newLine({ kind: 'income', category_id: catId('income', 'Salary'), is_payroll: true }),
      newLine({ kind: 'savings', category_id: catId('savings', '401(k)'), is_payroll: true }),
      newLine({ kind: 'savings', category_id: catId('savings', 'HSA'), is_payroll: true }),
    ])
  }

  const save = useMutate(async (v: { ruleRow: RecurringRule; lineRows: RuleLine[] }) => {
    const lineRows = v.lineRows.map((l) => ({ ...l, rule_id: v.ruleRow.id }))
    check(await db().from('recurring_rules').upsert(v.ruleRow))
    check(await db().from('recurring_rule_lines').upsert(lineRows))
    // delete only lines that were removed, so kept lines keep their ids (and their occurrence keys)
    const keep = lineRows.map((l) => l.id).join(',')
    check(await db().from('recurring_rule_lines').delete().eq('rule_id', v.ruleRow.id).not('id', 'in', `(${keep})`))

    // backfill start month .. now (max 36), skipping months that already have generated rows for this rule
    const existing = await selectAll<Transaction>('transactions', (q) => q.eq('recurring_rule_id', v.ruleRow.id))
    const have = new Set(existing.map((t) => monthOf(t.date)))
    const months = backfillMonths(v.ruleRow.start_date, currentMonth()).filter((m) => !have.has(m))
    await materializeMonths([v.ruleRow], lineRows, months)
  }, 'Rule saved')

  function submit() {
    const parsed = ruleSchema.safeParse({
      name, frequency,
      day_of_month: frequency === 'biweekly' ? null : day1,
      day_of_month_2: frequency === 'semimonthly' ? day2 : null,
      anchor_date: frequency === 'biweekly' ? anchor || null : null,
      start_date: start,
      end_date: end || null,
      lines: lines.map((l) => ({ ...l, amount_cents: toCents(l.amount) })),
    })
    const err = firstError(parsed)
    if (err) return setError(err)
    const d = parsed.data!
    setError(null)
    save.mutate(
      {
        ruleRow: {
          id: rule?.id ?? crypto.randomUUID(), name: d.name, frequency: d.frequency, day_of_month: d.day_of_month,
          day_of_month_2: d.day_of_month_2, anchor_date: d.anchor_date, start_date: d.start_date, end_date: d.end_date,
          active: rule?.active ?? true,
        },
        lineRows: d.lines.map((l) => ({ ...l, rule_id: rule?.id ?? '' })),
      },
      { onSuccess: onDone },
    )
  }

  const daySelect = (value: number, onChange: (n: number) => void) => (
    <select className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {dayOptions.map((d) => <option key={d} value={d}>{dayText(d)}</option>)}
    </select>
  )

  return (
    <Modal title={rule ? 'Edit rule' : 'New rule'} onClose={onDone}>
      <div className="space-y-3">
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Paycheck, Rent..." autoFocus /></Field>
        <Segmented value={frequency} onChange={setFrequency} options={[
          { value: 'monthly', label: 'Monthly' }, { value: 'semimonthly', label: 'Twice/mo' }, { value: 'biweekly', label: 'Biweekly' },
        ]} />
        {frequency === 'monthly' && <Field label="Day of month">{daySelect(day1, setDay1)}</Field>}
        {frequency === 'semimonthly' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="First day">{daySelect(day1, setDay1)}</Field>
            <Field label="Second day">{daySelect(day2, setDay2)}</Field>
          </div>
        )}
        {frequency === 'biweekly' && (
          <Field label="Anchor date" hint="Any known payday. Occurrences repeat every 14 days from it.">
            <input className="input" type="date" value={anchor} onChange={(e) => setAnchor(e.target.value)} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date"><input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="End date (optional)"><input className="input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium text-slate-600">Lines</div>
          {lines.map((l, i) => (
            <div key={l.id} className="space-y-2 rounded-lg border border-slate-200 p-2">
              <div className="grid grid-cols-2 gap-2">
                <select className="input" value={l.kind} onChange={(e) => patchLine(i, { kind: e.target.value as CategoryKind, category_id: null })}>
                  <option value="expense">Expense</option><option value="income">Income</option><option value="savings">Savings</option>
                </select>
                <input className="input" inputMode="decimal" placeholder="Amount" value={l.amount} onChange={(e) => patchLine(i, { amount: e.target.value })} />
                <select className="input" value={l.category_id ?? ''} onChange={(e) => patchLine(i, { category_id: e.target.value || null })}>
                  <option value="">No category</option>
                  {categories.filter((c) => c.kind === l.kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select className="input" value={l.account_id ?? ''} onChange={(e) => patchLine(i, { account_id: e.target.value || null })}>
                  <option value="">No account</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="flex items-center justify-between">
                {l.kind !== 'expense' ? (
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={l.is_payroll} onChange={(e) => patchLine(i, { is_payroll: e.target.checked })} /> Payroll</label>
                ) : <span />}
                <button type="button" className="text-xs text-red-600" onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove</button>
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" className="btn flex-1" onClick={() => setLines([...lines, newLine()])}>+ Add line</button>
            <button type="button" className="btn flex-1" onClick={addPaycheckLines}>Add paycheck lines</button>
          </div>
          <p className="text-xs text-slate-500">Paycheck lines: net pay as income, plus 401(k) and HSA savings. Fill in the amounts.</p>
        </div>

        <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
          Edits only affect occurrences that have not been generated yet. Existing transactions keep their old values; if you change the schedule,
          the current month may get new dates alongside the old ones (use Exclude on This month).
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" onClick={submit} disabled={save.isPending}>Save rule</button>
      </div>
    </Modal>
  )
}
