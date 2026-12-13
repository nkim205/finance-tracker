import { useState } from 'react'
import { Empty, Field, Modal, MonthPicker, PageHeader, ProgressBar } from '../components/ui'
import {
  useAccounts, useBudgets, useCategories, useFundEntries, useFunds, useMutate, useSnapshots,
} from '../lib/data'
import { check, db } from '../lib/supabase'
import { centsToInput, formatCents, toCents } from '../lib/money'
import { centsOrNull, firstError, fundEntrySchema, fundSchema, snapshotSchema } from '../lib/schemas'
import { computeFund, contributionsInMonth, signedAmount, unassigned } from '../lib/funds'
import { latestSnapshots } from '../lib/networth'
import { longDate, today } from '../lib/dates'
import { useMonth } from '../lib/month'
import type { Fund, FundEntry, FundEntryType } from '../lib/types'

const typeLabel: Record<FundEntryType, string> = {
  contribution: 'Contribute', withdrawal: 'Withdraw', interest: 'Interest', adjustment: 'Adjust',
}

export default function Funds() {
  const { month } = useMonth()
  const funds = useFunds().data
  const entries = useFundEntries().data
  const accounts = useAccounts().data
  const snaps = useSnapshots().data
  const budgets = useBudgets().data

  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState<Fund | 'new' | null>(null)
  const [entryFor, setEntryFor] = useState<{ fund: Fund; type: FundEntryType } | null>(null)
  const [reconcile, setReconcile] = useState<string | null>(null) // account id
  const [assign, setAssign] = useState<{ accountId: string; amount: number } | null>(null)

  const visible = funds.filter((f) => showArchived || !f.archived)
  const latest = latestSnapshots(snaps)
  const entriesOf = (id: string) => entries.filter((e) => e.fund_id === id)
  const balanceOf = (id: string) => computeFund(entriesOf(id)).balance

  const accountsWithFunds = accounts.filter((a) => funds.some((f) => f.account_id === a.id && !f.archived))

  return (
    <div className="space-y-4">
      <PageHeader
        title="Funds" icon="🏦" subtitle="Savings buckets inside your real accounts"
        help={
          <>
            <p>A fund is a <b>virtual bucket</b>, like "Emergency" or "Korea", that lives inside a real account (say your HYSA). It tracks how much of that account's money is earmarked for what.</p>
            <ul>
              <li><b>Principal</b> = money you put in. <b>Interest</b> = growth or loss on top. <b>Balance</b> = both together.</li>
              <li>Buttons on each card: <b>Contribute</b> (add money), <b>Withdraw</b> (spend from it), <b>Interest</b> (record growth), <b>Adjust</b> (fix a mistake).</li>
              <li><b>Withdrawals take from principal and interest in proportion</b>, so spending a Korea trip doesn't use up only your own money.</li>
              <li>The <b>monthly goal</b> bar compares this month's contributions to the budget target of the fund's linked savings category.</li>
              <li><b>Reconcile</b> (bottom): type in the account's real balance. Anything not assigned to a fund shows as <b>unassigned interest</b>; use <b>Assign to fund</b> to file it.</li>
            </ul>
          </>
        }
      >
        <MonthPicker />
        <button className="btn-primary" onClick={() => setEditing('new')}>+ New fund</button>
      </PageHeader>

      {visible.length === 0 && <Empty>No funds yet. Click "+ New fund" to create one for Emergency, Korea or Car Maintenance. Link it to its savings category so the monthly goal fills in.</Empty>}

      <div className="grid gap-3 md:grid-cols-2">
        {visible.map((f) => {
          const b = computeFund(entriesOf(f.id))
          const goal = (f.category_id && budgets.find((x) => x.month === month && x.category_id === f.category_id)?.target_cents) || f.monthly_goal_cents || 0
          const contributed = contributionsInMonth(entriesOf(f.id), month)
          return (
            <FundCard key={f.id} fund={f} b={b} goal={goal} contributed={contributed}
              entries={entriesOf(f.id)} accountName={accounts.find((a) => a.id === f.account_id)?.name}
              onEntry={(type) => setEntryFor({ fund: f, type })} onEdit={() => setEditing(f)} />
          )
        })}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived funds
      </label>

      {accountsWithFunds.length > 0 && (
        <section className="card space-y-3 border-t-4 border-t-amber-500">
          <h2 className="font-semibold">🔍 Reconcile with real balances</h2>
          <p className="text-sm text-slate-500">
            Check that your funds add up to the real account. Click <b>Reconcile</b> and type the balance your bank shows today;
            whatever is not assigned to a fund shows up as unassigned interest.
          </p>
          {accountsWithFunds.map((a) => {
            const real = latest.get(a.id)
            const sum = funds.filter((f) => f.account_id === a.id && !f.archived).reduce((s, f) => s + balanceOf(f.id), 0)
            const un = real ? unassigned(real.balance_cents, [sum]) : null
            return (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                <div>
                  <div className="font-medium">{a.name}</div>
                  <div className="text-xs text-slate-500">
                    {real ? `Real ${formatCents(real.balance_cents)} (${longDate(real.date)})` : 'No balance recorded'} · In funds {formatCents(sum)}
                  </div>
                  {un != null && (
                    <div className={`text-sm font-medium ${un === 0 ? 'text-slate-500' : 'text-amber-600'}`}>
                      Unassigned interest: {formatCents(un)}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button className="btn" onClick={() => setReconcile(a.id)}>Reconcile</button>
                  {un != null && un !== 0 && <button className="btn" onClick={() => setAssign({ accountId: a.id, amount: un })}>Assign to fund</button>}
                </div>
              </div>
            )
          })}
        </section>
      )}

      {editing && <FundForm fund={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      {entryFor && <FundEntryForm fund={entryFor.fund} defaultType={entryFor.type} onDone={() => setEntryFor(null)} />}
      {reconcile && <ReconcileModal accountId={reconcile} initial={latest.get(reconcile)?.balance_cents} onDone={() => setReconcile(null)} />}
      {assign && <AssignModal accountId={assign.accountId} amount={assign.amount} onDone={() => setAssign(null)} />}
    </div>
  )
}

function FundCard({ fund, b, goal, contributed, entries, accountName, onEntry, onEdit }: {
  fund: Fund; b: ReturnType<typeof computeFund>; goal: number; contributed: number
  entries: FundEntry[]; accountName?: string; onEntry: (t: FundEntryType) => void; onEdit: () => void
}) {
  const [history, setHistory] = useState(false)
  const remove = useMutate(async (id: string) => check(await db().from('fund_entries').delete().eq('id', id)))

  return (
    <div className={`card space-y-2 border-t-4 border-t-violet-500 ${fund.archived ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between">
        <div>
          <div className="font-semibold">{fund.name}{fund.archived && ' (archived)'}</div>
          {accountName && <div className="text-xs text-slate-500">in {accountName}</div>}
        </div>
        <button className="text-sm text-indigo-600" onClick={onEdit}>Edit</button>
      </div>
      <div className="text-2xl font-bold">{formatCents(b.balance)}</div>
      <div className="grid grid-cols-3 gap-2 text-xs text-slate-600">
        <div className="rounded-lg bg-slate-50 p-2">Principal<br /><span className="font-semibold text-slate-900">{formatCents(b.principal)}</span></div>
        <div className="rounded-lg bg-emerald-50 p-2">Interest<br /><span className="font-semibold text-emerald-700">{formatCents(b.interest)}</span></div>
        <div className="rounded-lg bg-slate-50 p-2">In / out<br /><span className="font-semibold text-slate-900">{formatCents(b.contributed, { whole: true })} / {formatCents(b.withdrawn, { whole: true })}</span></div>
      </div>
      {fund.target_cents ? (
        <div>
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>Target {formatCents(fund.target_cents, { whole: true })}</span>
            <span>{Math.round((b.balance / fund.target_cents) * 100)}%</span>
          </div>
          <ProgressBar value={b.balance} max={fund.target_cents} color="#16a34a" redWhenOver={false} />
        </div>
      ) : null}
      {goal > 0 && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>This month</span>
            <span>{formatCents(contributed, { whole: true })} of {formatCents(goal, { whole: true })} goal</span>
          </div>
          <ProgressBar value={contributed} max={goal} color="#6366f1" redWhenOver={false} />
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {(['contribution', 'withdrawal', 'interest', 'adjustment'] as FundEntryType[]).map((t) => (
          <button key={t} className="btn px-2 py-1 text-xs" onClick={() => onEntry(t)}>{typeLabel[t]}</button>
        ))}
        <button className="btn px-2 py-1 text-xs" onClick={() => setHistory(!history)}>{history ? 'Hide history' : 'History'}</button>
      </div>
      {history && (
        <ul className="divide-y divide-slate-100 text-sm">
          {[...entries].sort((a, c) => c.date.localeCompare(a.date)).map((e) => (
            <li key={e.id} className="flex items-center justify-between py-1.5">
              <span>{longDate(e.date)} · {e.type}{e.note ? ` · ${e.note}` : ''}</span>
              <span className="flex items-center gap-2">
                <span className={e.amount_cents < 0 ? 'text-red-600' : 'text-emerald-600'}>{formatCents(e.amount_cents)}</span>
                <button className="text-xs text-red-600" onClick={() => window.confirm('Delete this entry?') && remove.mutate(e.id)}>Delete</button>
              </span>
            </li>
          ))}
          {entries.length === 0 && <li className="py-2 text-slate-500">No entries.</li>}
        </ul>
      )}
    </div>
  )
}

function FundForm({ fund, onDone }: { fund?: Fund; onDone: () => void }) {
  const accounts = useAccounts().data.filter((a) => !a.archived)
  const categories = useCategories().data.filter((c) => c.kind === 'savings' && !c.archived)
  const [name, setName] = useState(fund?.name ?? '')
  const [accountId, setAccountId] = useState(fund?.account_id ?? '')
  const [categoryId, setCategoryId] = useState(fund?.category_id ?? '')
  const [target, setTarget] = useState(centsToInput(fund?.target_cents))
  const [goal, setGoal] = useState(centsToInput(fund?.monthly_goal_cents))
  const [error, setError] = useState<string | null>(null)

  const save = useMutate(async (row: Record<string, unknown>) => {
    if (fund) check(await db().from('funds').update(row).eq('id', fund.id))
    else check(await db().from('funds').insert(row))
  }, 'Saved')
  const archive = useMutate(async () => check(await db().from('funds').update({ archived: !fund!.archived }).eq('id', fund!.id)))

  function submit() {
    const parsed = fundSchema.safeParse({
      name, account_id: accountId || null, category_id: categoryId || null,
      target_cents: centsOrNull(target), monthly_goal_cents: centsOrNull(goal),
    })
    const err = firstError(parsed)
    if (err) return setError(err)
    save.mutate(parsed.data!, { onSuccess: onDone })
  }

  return (
    <Modal title={fund ? 'Edit fund' : 'New fund'} onClose={onDone}>
      <div className="space-y-3">
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Account" hint="The real account this money sits in.">
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">None</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field label="Linked savings category" hint="Its budget target becomes the monthly goal, and savings transactions can add to this fund.">
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target ($)"><input className="input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
          <Field label="Monthly goal ($)"><input className="input" inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} /></Field>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button className="btn-primary flex-1" onClick={submit} disabled={save.isPending}>Save</button>
          {fund && <button className="btn" onClick={() => archive.mutate(undefined, { onSuccess: onDone })}>{fund.archived ? 'Unarchive' : 'Archive'}</button>}
        </div>
      </div>
    </Modal>
  )
}

/** One form for contribution / withdrawal / interest / adjustment entries. */
function FundEntryForm({ fund, defaultType, onDone }: { fund: Fund; defaultType: FundEntryType; onDone: () => void }) {
  const [type, setType] = useState<FundEntryType>(defaultType)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = useMutate(async (row: Record<string, unknown>) => check(await db().from('fund_entries').insert(row)), 'Entry added')

  function submit() {
    const cents = toCents(amount)
    const parsed = fundEntrySchema.safeParse({
      fund_id: fund.id, date, type, note: note.trim() || null,
      amount_cents: cents == null ? null : signedAmount(type, cents),
    })
    const err = firstError(parsed)
    if (err) return setError(err)
    save.mutate(parsed.data!, { onSuccess: onDone })
  }

  return (
    <Modal title={`${fund.name}: ${typeLabel[type]}`} onClose={onDone}>
      <div className="space-y-3">
        <Field label="Type">
          <select className="input" value={type} onChange={(e) => setType(e.target.value as FundEntryType)}>
            {(Object.keys(typeLabel) as FundEntryType[]).map((t) => <option key={t} value={t}>{typeLabel[t]}</option>)}
          </select>
        </Field>
        <Field label="Amount ($)" hint={type === 'adjustment' ? 'Signed: use a minus for a decrease.' : type === 'withdrawal' ? 'Enter a positive number; it is subtracted, split between principal and interest proportionally.' : undefined}>
          <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Field label="Date"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Note"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" onClick={submit} disabled={save.isPending}>Add entry</button>
      </div>
    </Modal>
  )
}

function ReconcileModal({ accountId, initial, onDone }: { accountId: string; initial?: number; onDone: () => void }) {
  const [balance, setBalance] = useState(centsToInput(initial))
  const [error, setError] = useState<string | null>(null)
  const save = useMutate(async (row: Record<string, unknown>) =>
    check(await db().from('account_snapshots').upsert(row, { onConflict: 'user_id,account_id,date' })), 'Balance recorded')

  function submit() {
    const parsed = snapshotSchema.safeParse({ account_id: accountId, date: today(), balance_cents: toCents(balance) })
    const err = firstError(parsed)
    if (err) return setError(err)
    save.mutate(parsed.data!, { onSuccess: onDone })
  }

  return (
    <Modal title="Reconcile" onClose={onDone}>
      <div className="space-y-3">
        <Field label="Real balance today ($)"><input className="input" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} autoFocus /></Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" onClick={submit} disabled={save.isPending}>Save balance</button>
      </div>
    </Modal>
  )
}

function AssignModal({ accountId, amount, onDone }: { accountId: string; amount: number; onDone: () => void }) {
  const funds = useFunds().data.filter((f) => f.account_id === accountId && !f.archived)
  const [fundId, setFundId] = useState(funds[0]?.id ?? '')
  const save = useMutate(async () =>
    check(await db().from('fund_entries').insert({
      fund_id: fundId, date: today(), amount_cents: amount, type: amount > 0 ? 'interest' : 'adjustment', note: 'Assigned from reconcile',
    })), 'Assigned')

  return (
    <Modal title="Assign to fund" onClose={onDone}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          Record {formatCents(amount)} as {amount > 0 ? 'interest' : 'an adjustment'} on:
        </p>
        <select className="input" value={fundId} onChange={(e) => setFundId(e.target.value)}>
          {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <button className="btn-primary w-full" disabled={!fundId || save.isPending} onClick={() => save.mutate(undefined, { onSuccess: onDone })}>Assign</button>
      </div>
    </Modal>
  )
}
