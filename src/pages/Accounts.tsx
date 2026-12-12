import { useState } from 'react'
import { Empty, Field, Modal, PageHeader, Stat } from '../components/ui'
import { NetWorthChart } from '../components/charts'
import { useAccounts, useMutate, useSnapshots } from '../lib/data'
import { check, db } from '../lib/supabase'
import { centsToInput, formatCents, toCents } from '../lib/money'
import { accountSchema, firstError, snapshotSchema } from '../lib/schemas'
import { latestSnapshots, netWorthAt, netWorthSeries } from '../lib/networth'
import { longDate, today } from '../lib/dates'
import type { Account, AccountType } from '../lib/types'

const types: AccountType[] = ['checking', 'hysa', 'brokerage', 'retirement', 'hsa', 'credit_card', 'loan', 'other']
const isLiability = (t: AccountType) => t === 'credit_card' || t === 'loan'
const liquid = (t: AccountType) => t === 'checking' || t === 'hysa' || t === 'brokerage'

export default function Accounts() {
  const accounts = useAccounts().data
  const snaps = useSnapshots().data
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [bulk, setBulk] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  const latest = latestSnapshots(snaps)
  const list = accounts.filter((a) => showArchived || !a.archived)
  const removeSnap = useMutate(async (id: string) => check(await db().from('account_snapshots').delete().eq('id', id)))

  const group = (title: string, items: Account[]) => (
    <section className="card">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {items.length === 0 ? <Empty>None.</Empty> : (
        <ul className="divide-y divide-slate-100">
          {items.map((a) => {
            const s = latest.get(a.id)
            return (
              <li key={a.id} className={`flex items-center justify-between py-2 ${a.archived ? 'opacity-50' : ''}`}>
                <button className="text-left" onClick={() => setEditing(a)}>
                  <div className="text-sm font-medium">{a.name}{a.archived && ' (archived)'}</div>
                  <div className="text-xs text-slate-500">{a.type}{s ? ` · as of ${longDate(s.date)}` : ' · no balance yet'}</div>
                </button>
                <span className="font-semibold">{s ? formatCents(s.balance_cents) : '—'}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )

  return (
    <div className="space-y-4">
      <PageHeader title="Accounts & net worth">
        <button className="btn" onClick={() => setBulk(true)} disabled={accounts.length === 0}>Update balances</button>
        <button className="btn-primary" onClick={() => setEditing('new')}>New account</button>
      </PageHeader>

      <Stat label="Net worth" value={formatCents(netWorthAt(snaps, accounts.filter((a) => !a.archived || latest.has(a.id))), { whole: true })} sub="latest snapshot per account; liabilities subtract" />
      <section className="card">
        <NetWorthChart data={netWorthSeries(snaps, accounts)} />
      </section>

      {group('Assets', list.filter((a) => a.is_asset))}
      {group('Liabilities', list.filter((a) => !a.is_asset))}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived accounts
      </label>

      <section className="card">
        <h2 className="mb-2 font-semibold">Recent snapshots</h2>
        {snaps.length === 0 ? <Empty>No snapshots yet.</Empty> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {[...snaps].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20).map((s) => (
              <li key={s.id} className="flex items-center justify-between py-1.5">
                <span>{longDate(s.date)} · {accounts.find((a) => a.id === s.account_id)?.name ?? 'Deleted account'}</span>
                <span className="flex items-center gap-3">
                  {formatCents(s.balance_cents)}
                  <button className="text-xs text-red-600" onClick={() => window.confirm('Delete this snapshot?') && removeSnap.mutate(s.id)}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && <AccountForm account={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      {bulk && <BulkBalances accounts={accounts.filter((a) => !a.archived)} latest={latest} onDone={() => setBulk(false)} />}
    </div>
  )
}

function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'checking')
  const [isAsset, setIsAsset] = useState(account?.is_asset ?? true)
  const [inRunway, setInRunway] = useState(account?.include_in_runway ?? true)
  const [error, setError] = useState<string | null>(null)

  const save = useMutate(async (row: Record<string, unknown>) => {
    if (account) check(await db().from('accounts').update(row).eq('id', account.id))
    else check(await db().from('accounts').insert(row))
  }, 'Saved')
  const archive = useMutate(async () => check(await db().from('accounts').update({ archived: !account!.archived }).eq('id', account!.id)))

  function pickType(t: AccountType) {
    setType(t)
    setIsAsset(!isLiability(t)) // credit cards and loans default to liabilities
    setInRunway(liquid(t))
  }

  function submit() {
    const parsed = accountSchema.safeParse({ name, type, is_asset: isAsset, include_in_runway: inRunway })
    const err = firstError(parsed)
    if (err) return setError(err)
    save.mutate(parsed.data!, { onSuccess: onDone })
  }

  return (
    <Modal title={account ? 'Edit account' : 'New account'} onClose={onDone}>
      <div className="space-y-3">
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Type">
          <select className="input" value={type} onChange={(e) => pickType(e.target.value as AccountType)}>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isAsset} onChange={(e) => setIsAsset(e.target.checked)} /> Asset (uncheck for a liability)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={inRunway} onChange={(e) => setInRunway(e.target.checked)} /> Count as liquid for the runway</label>
        <p className="text-xs text-slate-500">Tip: record a $0 snapshot when you close an account, then archive it.</p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button className="btn-primary flex-1" onClick={submit} disabled={save.isPending}>Save</button>
          {account && <button className="btn" onClick={() => archive.mutate(undefined, { onSuccess: onDone })}>{account.archived ? 'Unarchive' : 'Archive'}</button>}
        </div>
      </div>
    </Modal>
  )
}

function BulkBalances({ accounts, latest, onDone }: { accounts: Account[]; latest: Map<string, { balance_cents: number }>; onDone: () => void }) {
  const [date, setDate] = useState(today())
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(accounts.map((a) => [a.id, centsToInput(latest.get(a.id)?.balance_cents)])),
  )
  const [error, setError] = useState<string | null>(null)

  const save = useMutate(async (rows: Record<string, unknown>[]) =>
    check(await db().from('account_snapshots').upsert(rows, { onConflict: 'user_id,account_id,date' })), 'Balances saved')

  function submit() {
    const rows = []
    for (const a of accounts) {
      if ((values[a.id] ?? '').trim() === '') continue
      const parsed = snapshotSchema.safeParse({ account_id: a.id, date, balance_cents: toCents(values[a.id]) })
      const err = firstError(parsed)
      if (err) return setError(`${a.name}: ${err}`)
      rows.push(parsed.data!)
    }
    if (rows.length === 0) return setError('Enter at least one balance')
    save.mutate(rows, { onSuccess: onDone })
  }

  return (
    <Modal title="Update balances" onClose={onDone}>
      <div className="space-y-3">
        <Field label="As of"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {accounts.map((a) => (
          <Field key={a.id} label={`${a.name}${a.is_asset ? '' : ' (amount owed)'}`}>
            <input className="input" inputMode="decimal" value={values[a.id] ?? ''} onChange={(e) => setValues({ ...values, [a.id]: e.target.value })} />
          </Field>
        ))}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" onClick={submit} disabled={save.isPending}>Save balances</button>
      </div>
    </Modal>
  )
}
