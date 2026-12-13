import { useEffect, useState } from 'react'
import { Empty, Field, Modal, PageHeader, Section, Stat } from '../components/ui'
import { NetWorthChart } from '../components/charts'
import { useAccounts, useMutate, useSnapshots } from '../lib/data'
import { check, db } from '../lib/supabase'
import { centsToInput, formatCents, toCents } from '../lib/money'
import { accountSchema, firstError, snapshotSchema } from '../lib/schemas'
import { latestSnapshots, netWorthAt, netWorthSeries } from '../lib/networth'
import { longDate, today } from '../lib/dates'
import type { Account, AccountType, Snapshot } from '../lib/types'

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
  const sorted = [...snaps].sort((a, b) => b.date.localeCompare(a.date))

  const group = (title: string, items: Account[]) => (
    <Section
      title={title} icon={title === 'Assets' ? '💰' : '💳'} accent={title === 'Assets' ? 'green' : 'red'}
      subtitle={title === 'Assets' ? 'Things you own. Click an account to edit it and its balance history.' : 'Things you owe (credit cards, loans). Balances are the amount owed.'}
    >
      {items.length === 0 ? <Empty>{title === 'Assets' ? 'No accounts yet. Click "+ New account".' : 'None. Nice.'}</Empty> : (
        <ul className="divide-y divide-slate-100">
          {items.map((a) => {
            const s = latest.get(a.id)
            return (
              <li key={a.id} className={a.archived ? 'opacity-50' : ''}>
                <button className="flex w-full items-center justify-between py-2 text-left hover:bg-slate-50" onClick={() => setEditing(a)}>
                  <span>
                    <span className="block text-sm font-medium">{a.name}{a.archived && ' (archived)'}</span>
                    <span className="block text-xs text-slate-500">{a.type}{s ? ` · as of ${longDate(s.date)}` : ' · no balance yet'}</span>
                  </span>
                  <span className="font-semibold">{s ? formatCents(s.balance_cents) : '—'}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title="Accounts & net worth" icon="💳" subtitle="Where your money lives and what you're worth"
        help={
          <>
            <p>Your balances come only from <b>snapshots</b>: a balance you record for an account on a date. Transactions never change balances, so the app never guesses.</p>
            <ul>
              <li><b>Update balances</b>: pick a date and type each account's balance. Pick an older date to see or fix what you entered then. Blank = unchanged.</li>
              <li><b>Click an account</b> to rename it, archive it, or edit its <b>balance history</b> (change a date or amount, delete, or add one).</li>
              <li><b>Net worth</b> = assets − debts, using the latest balance of each account.</li>
              <li>Accounts marked <b>liquid</b> (checking, HYSA, brokerage) feed the Runway page's starting balance.</li>
              <li>Closing an account? Record a $0 balance, then archive it.</li>
            </ul>
          </>
        }
      >
        <button className="btn" onClick={() => setBulk(true)} disabled={accounts.length === 0}>✏️ Update balances</button>
        <button className="btn-primary" onClick={() => setEditing('new')}>+ New account</button>
      </PageHeader>

      <Stat label="Net worth" accent="green" value={formatCents(netWorthAt(snaps, accounts.filter((a) => !a.archived || latest.has(a.id))), { whole: true })} sub="assets minus debts, from your latest balances" />
      <Section title="Net worth over time" icon="📈" accent="green" subtitle="One point per date you recorded balances">
        <NetWorthChart data={netWorthSeries(snaps, accounts)} />
      </Section>

      {group('Assets', list.filter((a) => a.is_asset))}
      {group('Liabilities', list.filter((a) => !a.is_asset))}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived accounts
      </label>

      <Section title="Recent balance entries" icon="🕑" accent="slate" subtitle="Your 20 latest recorded balances. Edit the date or amount and press Save.">
        {snaps.length === 0 ? <Empty>No balances yet. Click "+ New account" and enter a starting balance.</Empty> : (
          <div className="space-y-2">
            {sorted.slice(0, 20).map((s) => (
              <SnapshotRow key={`${s.id}-${s.date}-${s.balance_cents}`} snap={s} label={accounts.find((a) => a.id === s.account_id)?.name ?? 'Deleted account'} />
            ))}
          </div>
        )}
      </Section>

      {editing && (
        <AccountForm
          key={editing === 'new' ? 'new' : editing.id}
          account={editing === 'new' ? undefined : editing}
          snaps={editing === 'new' ? [] : sorted.filter((s) => s.account_id === editing.id)}
          onDone={() => setEditing(null)}
        />
      )}
      {bulk && <BulkBalances accounts={accounts.filter((a) => !a.archived)} snaps={snaps} onDone={() => setBulk(false)} />}
    </div>
  )
}

/** One editable balance snapshot: change the date or amount and save, or delete it. */
function SnapshotRow({ snap, label }: { snap: Snapshot; label?: string }) {
  const [date, setDate] = useState(snap.date)
  const [balance, setBalance] = useState(centsToInput(snap.balance_cents))
  const [error, setError] = useState<string | null>(null)

  const dirty = date !== snap.date || toCents(balance) !== snap.balance_cents
  const save = useMutate(async (row: Record<string, unknown>) =>
    check(await db().from('account_snapshots').update(row).eq('id', snap.id)), 'Balance updated')
  const remove = useMutate(async () => check(await db().from('account_snapshots').delete().eq('id', snap.id)), 'Snapshot deleted')

  function submit() {
    const parsed = snapshotSchema.safeParse({ account_id: snap.account_id, date, balance_cents: toCents(balance) })
    const err = firstError(parsed)
    if (err) return setError(err)
    setError(null)
    save.mutate({ date: parsed.data!.date, balance_cents: parsed.data!.balance_cents })
  }

  return (
    <div className="rounded-lg border border-slate-200 p-2">
      {label && <div className="mb-1 text-xs font-medium text-slate-500">{label}</div>}
      <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        <input className="input" inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} aria-label="Balance" />
        <div className="flex gap-1">
          {dirty && <button className="btn-primary px-2" onClick={submit} disabled={save.isPending}>Save</button>}
          <button className="btn-danger px-2" aria-label="Delete snapshot"
            onClick={() => window.confirm('Delete this snapshot?') && remove.mutate(undefined)}>×</button>
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}

/** Add a balance for one account on a chosen date (replaces that date's balance if one exists). */
function AddSnapshot({ accountId }: { accountId: string }) {
  const [date, setDate] = useState(today())
  const [balance, setBalance] = useState('')
  const [error, setError] = useState<string | null>(null)
  const add = useMutate(async (row: Record<string, unknown>) =>
    check(await db().from('account_snapshots').upsert(row, { onConflict: 'user_id,account_id,date' })), 'Balance added')

  function submit() {
    const parsed = snapshotSchema.safeParse({ account_id: accountId, date, balance_cents: toCents(balance) })
    const err = firstError(parsed)
    if (err) return setError(err)
    setError(null)
    add.mutate(parsed.data!, { onSuccess: () => setBalance('') })
  }

  return (
    <div>
      <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        <input className="input" inputMode="decimal" placeholder="Balance" value={balance} onChange={(e) => setBalance(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()} aria-label="New balance" />
        <button className="btn-primary px-3" onClick={submit} disabled={add.isPending}>Add</button>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}

function AccountForm({ account, snaps, onDone }: { account?: Account; snaps: Snapshot[]; onDone: () => void }) {
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<AccountType>(account?.type ?? 'checking')
  const [isAsset, setIsAsset] = useState(account?.is_asset ?? true)
  const [inRunway, setInRunway] = useState(account?.include_in_runway ?? true)
  const [startBalance, setStartBalance] = useState('')
  const [startDate, setStartDate] = useState(today())
  const [error, setError] = useState<string | null>(null)

  const save = useMutate(async (v: { row: Record<string, unknown>; start?: Record<string, unknown> }) => {
    if (account) {
      check(await db().from('accounts').update(v.row).eq('id', account.id))
      return
    }
    const created = check(await db().from('accounts').insert(v.row).select('id').single())
    if (v.start) check(await db().from('account_snapshots').insert({ ...v.start, account_id: created!.id }))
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

    let start: Record<string, unknown> | undefined
    if (!account && startBalance.trim() !== '') {
      const snap = snapshotSchema.safeParse({ account_id: 'new', date: startDate, balance_cents: toCents(startBalance) })
      const snapErr = firstError(snap)
      if (snapErr) return setError(snapErr)
      start = { date: snap.data!.date, balance_cents: snap.data!.balance_cents }
    }
    setError(null)
    save.mutate({ row: parsed.data!, start }, { onSuccess: onDone })
  }

  return (
    <Modal title={account ? account.name : 'New account'} onClose={onDone}>
      <div className="space-y-3">
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!account} /></Field>
        <Field label="Type">
          <select className="input" value={type} onChange={(e) => pickType(e.target.value as AccountType)}>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isAsset} onChange={(e) => setIsAsset(e.target.checked)} /> Asset (uncheck for a liability)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={inRunway} onChange={(e) => setInRunway(e.target.checked)} /> Count as liquid for the runway</label>

        {!account && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={isAsset ? 'Starting balance ($)' : 'Amount owed ($)'}>
              <input className="input" inputMode="decimal" placeholder="Optional" value={startBalance} onChange={(e) => setStartBalance(e.target.value)} />
            </Field>
            <Field label="As of"><input className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
          </div>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button className="btn-primary flex-1" onClick={submit} disabled={save.isPending}>{account ? 'Save changes' : 'Create account'}</button>
          {account && <button className="btn" onClick={() => archive.mutate(undefined, { onSuccess: onDone })}>{account.archived ? 'Unarchive' : 'Archive'}</button>}
        </div>

        {account && (
          <div className="space-y-2 border-t border-slate-200 pt-3">
            <div className="text-sm font-semibold">Balance history</div>
            <p className="text-xs text-slate-500">
              Edit any date or amount and press Save. {isAsset ? '' : 'Liabilities are the amount owed. '}Record a $0 balance when you close an account, then archive it.
            </p>
            <AddSnapshot accountId={account.id} />
            {snaps.length === 0 && <Empty>No balances yet.</Empty>}
            {snaps.map((s) => <SnapshotRow key={`${s.id}-${s.date}-${s.balance_cents}`} snap={s} />)}
          </div>
        )}
      </div>
    </Modal>
  )
}

function BulkBalances({ accounts, snaps, onDone }: { accounts: Account[]; snaps: Snapshot[]; onDone: () => void }) {
  const [date, setDate] = useState(today())
  const [values, setValues] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  // Load what is already recorded for the chosen date, so any date can be viewed and edited.
  useEffect(() => {
    setValues(Object.fromEntries(accounts.map((a) => {
      const existing = snaps.find((s) => s.account_id === a.id && s.date === date)
      return [a.id, existing ? centsToInput(existing.balance_cents) : '']
    })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date])

  // Hint: the most recent balance on or before the chosen date
  const previous = (id: string) =>
    snaps.filter((s) => s.account_id === id && s.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0]

  const save = useMutate(async (rows: Record<string, unknown>[]) =>
    check(await db().from('account_snapshots').upsert(rows, { onConflict: 'user_id,account_id,date' })), 'Balances saved')

  function submit() {
    const rows = []
    for (const a of accounts) {
      if ((values[a.id] ?? '').trim() === '') continue // blank = leave unchanged
      const parsed = snapshotSchema.safeParse({ account_id: a.id, date, balance_cents: toCents(values[a.id]) })
      const err = firstError(parsed)
      if (err) return setError(`${a.name}: ${err}`)
      rows.push(parsed.data!)
    }
    if (rows.length === 0) return setError('Enter at least one balance')
    setError(null)
    save.mutate(rows, { onSuccess: onDone })
  }

  return (
    <Modal title="Update balances" onClose={onDone}>
      <div className="space-y-3">
        <Field label="As of" hint="Pick any date to see and edit the balances recorded for it. Blank fields are left unchanged.">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {accounts.map((a) => {
          const prev = previous(a.id)
          return (
            <Field key={a.id} label={`${a.name}${a.is_asset ? '' : ' (amount owed)'}`}
              hint={prev ? `${prev.date === date ? 'Recorded' : 'Last'}: ${formatCents(prev.balance_cents)}${prev.date === date ? '' : ` (${longDate(prev.date)})`}` : undefined}>
              <input className="input" inputMode="decimal" value={values[a.id] ?? ''} onChange={(e) => setValues({ ...values, [a.id]: e.target.value })} />
            </Field>
          )
        })}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" onClick={submit} disabled={save.isPending}>Save balances</button>
      </div>
    </Modal>
  )
}
