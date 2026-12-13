import { useEffect, useState } from 'react'
import { Field, PageHeader, useToast } from '../components/ui'
import { useAuth } from '../lib/auth'
import { saveSettings, useCategories, useFunds, useMutate, useSettings } from '../lib/data'
import { check, db } from '../lib/supabase'
import { download, exportAll, exportTableCsv, TABLES } from '../lib/export'
import { categorySchema, firstError } from '../lib/schemas'
import type { Category, CategoryKind, SplitRow } from '../lib/types'

const kinds: { kind: CategoryKind; title: string }[] = [
  { kind: 'expense', title: 'Expense categories' },
  { kind: 'income', title: 'Income categories' },
  { kind: 'savings', title: 'Savings categories' },
]

export default function Settings() {
  const { session } = useAuth()
  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings" icon="⚙️" subtitle="Categories, extra-paycheck split, and your data"
        help={
          <ul>
            <li><b>Categories</b> are the labels on every transaction. Edit a name and click away to save it, pick a color, use ↑ ↓ to reorder, or archive one to hide it without losing history. Deleting leaves old transactions uncategorized.</li>
            <li><b>Extra paycheck split</b> is your default plan for a 3rd paycheck (for example 40% personal, 30% car fund, 30% stocks). It is only a suggestion when you allocate.</li>
            <li><b>Export</b> downloads all your data so you always have a backup.</li>
          </ul>
        }
      />
      <section className="card flex flex-wrap items-center justify-between gap-2 border-t-4 border-t-slate-300">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">👤 Signed in as</div>
          <div className="font-medium">{session?.user.email}</div>
        </div>
        <button className="btn" onClick={() => db().auth.signOut()}>Sign out</button>
      </section>
      {kinds.map((k) => <CategorySection key={k.kind} {...k} />)}
      <ExtraSplit />
      <ExportSection />
    </div>
  )
}

function CategorySection({ kind, title }: { kind: CategoryKind; title: string }) {
  const toast = useToast()
  const all = useCategories().data.filter((c) => c.kind === kind)
  const [newName, setNewName] = useState('')

  const update = useMutate(async (v: { id: string; patch: Record<string, unknown> }) =>
    check(await db().from('categories').update(v.patch).eq('id', v.id)))
  const add = useMutate(async (row: Record<string, unknown>) => check(await db().from('categories').insert(row)), 'Category added')
  const remove = useMutate(async (id: string) => check(await db().from('categories').delete().eq('id', id)))
  const reorder = useMutate(async (order: Category[]) => {
    // renumber the whole group so ties never leave the order ambiguous
    for (const [i, c] of order.entries()) {
      if (c.sort_order !== i + 1) check(await db().from('categories').update({ sort_order: i + 1 }).eq('id', c.id))
    }
  })

  function move(i: number, dir: -1 | 1) {
    const order = [...all]
    ;[order[i], order[i + dir]] = [order[i + dir], order[i]]
    reorder.mutate(order)
  }

  function submitNew() {
    const err = firstError(categorySchema.safeParse({ name: newName }))
    if (err) return toast(err, 'error')
    add.mutate({ name: newName.trim(), kind, sort_order: Math.max(0, ...all.map((c) => c.sort_order)) + 1 })
    setNewName('')
  }

  return (
    <section className={`card space-y-2 border-t-4 ${kind === 'expense' ? 'border-t-rose-500' : kind === 'income' ? 'border-t-emerald-500' : 'border-t-indigo-500'}`}>
      <div>
        <h2 className="font-semibold">{kind === 'expense' ? '🛒' : kind === 'income' ? '💵' : '🏦'} {title}</h2>
        <p className="text-xs text-slate-500">
          {kind === 'expense' ? 'What you spend money on.' : kind === 'income' ? 'Where money comes from.' : 'Where saved money goes (reserves, retirement, stocks).'}
        </p>
      </div>
      {all.map((c, i) => (
        <div key={c.id} className={`flex items-center gap-2 ${c.archived ? 'opacity-50' : ''}`}>
          <input type="color" className="h-9 w-9 shrink-0 cursor-pointer rounded border border-slate-300" value={c.color}
            onChange={(e) => update.mutate({ id: c.id, patch: { color: e.target.value } })} aria-label={`${c.name} color`} />
          <input className="input" defaultValue={c.name} key={c.name}
            onBlur={(e) => {
              const name = e.target.value.trim()
              if (name && name !== c.name) update.mutate({ id: c.id, patch: { name } })
              else e.target.value = c.name
            }} />
          <button className="btn px-2" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
          <button className="btn px-2" disabled={i === all.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
          <button className="btn px-2 text-xs" onClick={() => update.mutate({ id: c.id, patch: { archived: !c.archived } })}>{c.archived ? 'Unarchive' : 'Archive'}</button>
          <button className="btn-danger px-2" aria-label="Delete"
            onClick={() => window.confirm(`Delete "${c.name}"? Transactions keep existing but become uncategorized.`) && remove.mutate(c.id)}>×</button>
        </div>
      ))}
      <div className="flex gap-2 pt-2">
        <input className="input" placeholder="New category" value={newName} onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submitNew()} />
        <button className="btn-primary" onClick={submitNew}>Add</button>
      </div>
    </section>
  )
}

function ExtraSplit() {
  const { settings } = useSettings()
  const { session } = useAuth()
  const funds = useFunds().data.filter((f) => !f.archived)
  const [rows, setRows] = useState<SplitRow[]>([])
  useEffect(() => { if (settings) setRows(settings.extra_split) }, [settings])

  const save = useMutate(async (split: SplitRow[]) => saveSettings(session!.user.id, { extra_split: split }), 'Split saved')
  const patch = (i: number, p: Partial<SplitRow>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const total = rows.reduce((s, r) => s + (Number(r.percent) || 0), 0)

  return (
    <section className="card space-y-2 border-t-4 border-t-amber-500">
      <h2 className="font-semibold">🎁 Extra paycheck: suggested split</h2>
      <p className="text-sm text-slate-500">
        Used by “Apply suggested split” when you allocate a 3rd paycheck. For example Personal, Car down payment fund, Stocks / savings.
      </p>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-2 rounded-lg border border-slate-200 p-2 md:grid-cols-[1fr_1fr_6rem_auto]">
          <input className="input" placeholder="Label" value={r.label} onChange={(e) => patch(i, { label: e.target.value })} />
          <select className="input" value={r.fund_id ?? ''} onChange={(e) => patch(i, { fund_id: e.target.value || null })}>
            <option value="">No fund</option>
            {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <input className="input" inputMode="numeric" placeholder="%" value={r.percent} onChange={(e) => patch(i, { percent: Number(e.target.value) || 0 })} />
          <button className="btn-danger px-2" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove row">×</button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <button className="btn" onClick={() => setRows([...rows, { label: '', fund_id: null, percent: 0 }])}>+ Add row</button>
        <span className={`text-sm ${total === 100 ? 'text-emerald-600' : 'text-slate-500'}`}>{total}% assigned</span>
      </div>
      <button className="btn-primary" onClick={() => save.mutate(rows.filter((r) => r.label.trim()))} disabled={save.isPending}>Save split</button>
    </section>
  )
}

function ExportSection() {
  const toast = useToast()
  const [table, setTable] = useState<(typeof TABLES)[number]>('transactions')
  const [busy, setBusy] = useState(false)

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try { await fn() } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }

  return (
    <section className="card space-y-3 border-t-4 border-t-slate-400">
      <div>
        <h2 className="font-semibold">💾 Export / backup</h2>
        <p className="text-xs text-slate-500">Download your data. JSON has everything; CSV opens in Excel or Google Sheets.</p>
      </div>
      <button className="btn w-full" disabled={busy}
        onClick={() => run(async () => download('finance-tracker.json', JSON.stringify(await exportAll(), null, 2), 'application/json'))}>
        Export everything (JSON)
      </button>
      <Field label="Or one table as CSV">
        <div className="flex gap-2">
          <select className="input" value={table} onChange={(e) => setTable(e.target.value as (typeof TABLES)[number])}>
            {TABLES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button className="btn" disabled={busy} onClick={() => run(async () => download(`${table}.csv`, await exportTableCsv(table), 'text/csv'))}>CSV</button>
        </div>
      </Field>
    </section>
  )
}
