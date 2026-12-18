import { useState } from 'react'
import { Badge, Empty, kindAccent, Modal, MonthPicker, PageHeader } from '../components/ui'
import { TransactionForm } from '../components/TransactionForm'
import { useAccounts, useCategories, useMutate, useTransactions } from '../lib/data'
import { check, db } from '../lib/supabase'
import { dayLabel, monthEnd } from '../lib/dates'
import { formatCents } from '../lib/money'
import { useMonth } from '../lib/month'
import type { Transaction } from '../lib/types'

export default function Transactions() {
  const { month } = useMonth()
  const txs = useTransactions(month, monthEnd(month)).data
  const categories = useCategories().data
  const accounts = useAccounts().data

  const [kind, setKind] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [search, setSearch] = useState('')
  const [showSkipped, setShowSkipped] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)

  const restore = useMutate(async (id: string) => {
    check(await db().from('transactions').update({ status: 'posted' }).eq('id', id))
  }, 'Restored')

  const filtered = txs.filter(
    (t) =>
      (showSkipped || t.status === 'posted') &&
      (!kind || t.kind === kind) &&
      (!categoryId || t.category_id === categoryId) &&
      (!accountId || t.account_id === accountId) &&
      (!search || (t.note ?? '').toLowerCase().includes(search.toLowerCase())),
  )

  const days = [...new Set(filtered.map((t) => t.date))]
  const cat = (id: string | null) => categories.find((c) => c.id === id)
  // A negative amount reverses the usual direction (e.g. a refund shows as money back: green +)
  const sign = (t: Transaction) => {
    const neg = t.amount_cents < 0
    return t.kind === 'income' ? (neg ? '−' : '+') : t.kind === 'expense' ? (neg ? '+' : '−') : neg ? '−' : ''
  }
  const tone = (t: Transaction) =>
    t.kind === 'income' ? (t.amount_cents < 0 ? 'text-rose-600' : 'text-emerald-600')
    : t.kind === 'savings' ? 'text-indigo-600'
    : t.kind === 'expense' ? (t.amount_cents < 0 ? 'text-emerald-600' : 'text-rose-600')
    : 'text-slate-500'

  return (
    <div className="space-y-4">
      <PageHeader
        title="Transactions" icon="🧾" subtitle="Everything that happened this month, newest first"
        help={
          <ul>
            <li>Tap any row to <b>edit or delete</b> it. Use the filters to narrow by kind, category, account or note.</li>
            <li><Badge color="red">expense</Badge> <Badge color="green">income</Badge> <Badge color="indigo">savings</Badge> <Badge color="slate">transfer</Badge> Transfers (moving money between your own accounts) are ignored in all totals.</li>
            <li>Rows tagged <b>recurring</b> were created automatically by a rule. Deleting one just <b>excludes</b> it so it never comes back. Turn on "Show skipped" to find and <b>Restore</b> excluded ones.</li>
            <li><b>Negative amounts</b> are refunds, gifts or money back. A negative expense lowers your spending total (shown in green with a +).</li>
            <li>Add new ones with the <b>+ Add</b> button.</li>
          </ul>
        }
      >
        <MonthPicker />
      </PageHeader>

      <div className="card grid grid-cols-2 gap-2 md:grid-cols-4">
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">All kinds</option>
          {['expense', 'income', 'savings', 'transfer'].map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          <option value="">All accounts</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <input className="input" placeholder="Search notes" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="col-span-2 flex items-center gap-2 text-sm md:col-span-4">
          <input type="checkbox" checked={showSkipped} onChange={(e) => setShowSkipped(e.target.checked)} />
          Show skipped
        </label>
      </div>

      {days.length === 0 ? <Empty>No transactions match. Tap + Add to log one, or clear the filters.</Empty> : days.map((d) => (
        <section key={d}>
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{dayLabel(d)}</h2>
          <ul className="card divide-y divide-slate-100 p-0">
            {filtered.filter((t) => t.date === d).map((t) => (
              <li key={t.id} className={`flex items-center gap-3 px-4 py-3 ${t.status === 'skipped' ? 'opacity-50' : ''}`}>
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: cat(t.category_id)?.color ?? '#cbd5e1' }} />
                <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(t)}>
                  <div className={`truncate text-sm font-medium ${t.status === 'skipped' ? 'line-through' : ''}`}>
                    {t.note || cat(t.category_id)?.name || t.kind}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
                    <Badge color={kindAccent[t.kind]}>{t.kind}</Badge>
                    <span className="truncate">
                      {cat(t.category_id)?.name ?? 'Uncategorized'}
                      {t.account_id && ` · ${accounts.find((a) => a.id === t.account_id)?.name ?? ''}`}
                    </span>
                    {t.recurring_rule_id && <Badge color="violet">recurring</Badge>}
                    {t.is_payroll && <Badge color="sky">payroll</Badge>}
                  </div>
                </button>
                {t.status === 'skipped'
                  ? <button className="btn" onClick={() => restore.mutate(t.id)}>Restore</button>
                  : <span className={`text-sm font-semibold ${tone(t)}`}>{sign(t)}{formatCents(Math.abs(t.amount_cents))}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing && (
        <Modal title="Edit transaction" onClose={() => setEditing(null)}>
          <TransactionForm initial={editing} onDone={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  )
}
