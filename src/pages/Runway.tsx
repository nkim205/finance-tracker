import { useEffect, useState } from 'react'
import { Empty, Field, Modal, PageHeader, Stat } from '../components/ui'
import { RunwayChart } from '../components/charts'
import { useAuth } from '../lib/auth'
import { saveSettings, useCategories, useMutate, usePlanned, useSettings, useTransactions } from '../lib/data'
import { check, db } from '../lib/supabase'
import { centsToInput, formatCents, toCents } from '../lib/money'
import { firstError, plannedSchema, settingsSchema } from '../lib/schemas'
import { longDate, today } from '../lib/dates'
import { runwayActuals } from '../lib/runway'
import { useRunway } from '../lib/useRunway'
import type { PlannedExpense } from '../lib/types'

export default function Runway() {
  const { settings } = useSettings()
  const planned = usePlanned().data
  const runway = useRunway()
  const [editing, setEditing] = useState<PlannedExpense | 'new' | null>(null)

  const start = settings?.runway_start_date ?? today()
  const txs = useTransactions(start, today()).data
  const togglePaid = useMutate(async (p: PlannedExpense) => check(await db().from('planned_expenses').update({ paid: !p.paid }).eq('id', p.id)))
  const remove = useMutate(async (id: string) => check(await db().from('planned_expenses').delete().eq('id', id)))

  const actuals = settings?.runway_start_date
    ? runwayActuals({ txs, startDate: settings.runway_start_date, today: today(), monthlyLiving: settings.runway_monthly_living_cents, planned })
    : null

  return (
    <div className="space-y-4">
      <PageHeader title="Runway to first paycheck" />
      <SettingsForm />

      {!runway ? <Empty>Set your first paycheck date above to see the projection.</Empty> : (
        <>
          {!runway.hasSnapshots && (
            <p className="card text-sm text-amber-700">
              No balances recorded for liquid accounts yet. On the Accounts page, mark checking / HYSA / brokerage as liquid and use Update balances.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat
              label="Starting balance" value={formatCents(runway.startingBalance, { whole: true })}
              sub={`liquid on ${longDate(runway.startDate)}${runway.latestDate > runway.startDate ? ` · latest recorded ${formatCents(runway.latestBalance, { whole: true })}` : ''}`}
            />
            <Stat
              label="Items added" value={`−${formatCents(runway.result.plannedTotal, { whole: true })}`}
              sub={`${formatCents(runway.result.plannedPaid, { whole: true })} paid · ${formatCents(runway.result.plannedUnpaid, { whole: true })} upcoming`}
            />
            <Stat label="Living costs" value={`−${formatCents(runway.result.livingTotal, { whole: true })}`} sub={`${runway.result.days} days to paycheck`} />
            <Stat
              label="Projected leftover" value={formatCents(runway.result.projected, { whole: true })}
              tone={runway.result.safeToSpend >= 0 ? 'good' : 'bad'}
              sub={runway.result.safeToSpend >= 0 ? `${formatCents(runway.result.safeToSpend, { whole: true })} safe to spend` : `${formatCents(-runway.result.safeToSpend, { whole: true })} short of target`}
            />
          </div>
          <section className="card">
            <RunwayChart data={runway.result.series} target={settings!.runway_target_cents} />
          </section>
        </>
      )}

      {actuals && (
        <section className="card">
          <h2 className="mb-2 font-semibold">Actual vs plan since {longDate(settings!.runway_start_date!)}</h2>
          <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div>Actual spent<div className="text-lg font-bold">{formatCents(actuals.actualSpent, { whole: true })}</div></div>
            <div>Expected living<div className="text-lg font-bold">{formatCents(actuals.expectedLiving, { whole: true })}</div></div>
            <div>Paid planned<div className="text-lg font-bold">{formatCents(actuals.paidPlanned, { whole: true })}</div></div>
            <div>
              {actuals.variance >= 0 ? 'Under plan' : 'Over plan'}
              <div className={`text-lg font-bold ${actuals.variance >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatCents(Math.abs(actuals.variance), { whole: true })}</div>
            </div>
          </div>
        </section>
      )}

      <section className="card">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Planned one-off expenses</h2>
          <button className="btn-primary" onClick={() => setEditing('new')}>Add</button>
        </div>
        {planned.length === 0 ? <Empty>Trips, moving costs, deposits... add anything big before your first paycheck.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {[...planned].sort((a, b) => a.date.localeCompare(b.date)).map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <input type="checkbox" checked={p.paid} onChange={() => togglePaid.mutate(p)} aria-label={`${p.name} paid`} />
                <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(p)}>
                  <div className={`text-sm font-medium ${p.paid ? 'text-slate-400 line-through' : ''}`}>{p.name}</div>
                  <div className="text-xs text-slate-500">{longDate(p.date)}</div>
                </button>
                <span className="text-sm font-semibold">{formatCents(p.amount_cents)}</span>
                <button className="text-xs text-red-600" onClick={() => window.confirm(`Delete ${p.name}?`) && remove.mutate(p.id)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Every item you add lowers the projected leftover, paid or not. The checkbox only marks what has already happened.
          The starting balance stays fixed at the tracking start date, so don't re-enter paid items elsewhere.
        </p>
      </section>

      {editing && <PlannedForm planned={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
    </div>
  )
}

function SettingsForm() {
  const { settings } = useSettings()
  const { session } = useAuth()
  const [paycheck, setPaycheck] = useState('')
  const [startDate, setStartDate] = useState('')
  const [target, setTarget] = useState('')
  const [living, setLiving] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!settings) return
    setPaycheck(settings.first_paycheck_date ?? '')
    setStartDate(settings.runway_start_date ?? '')
    setTarget(centsToInput(settings.runway_target_cents))
    setLiving(centsToInput(settings.runway_monthly_living_cents))
  }, [settings])

  const save = useMutate(async (patch: Parameters<typeof saveSettings>[1]) => saveSettings(session!.user.id, patch), 'Saved')

  function submit() {
    const parsed = settingsSchema.safeParse({
      first_paycheck_date: paycheck || null,
      runway_start_date: startDate || null,
      runway_target_cents: toCents(target || '0'),
      runway_monthly_living_cents: toCents(living || '0'),
    })
    const err = firstError(parsed)
    if (err) return setError(err)
    setError(null)
    save.mutate(parsed.data!)
  }

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">Settings</h2>
      <div className="grid grid-cols-2 gap-3">
        <Field label="First paycheck date"><input className="input" type="date" value={paycheck} onChange={(e) => setPaycheck(e.target.value)} /></Field>
        <Field label="Tracking start date" hint="Your starting balance is the liquid balance recorded on this date."><input className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
        <Field label="Leftover target ($)"><input className="input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
        <Field label="Living costs per month ($)" hint="Groceries, gas, utilities, etc. excluding planned one-offs"><input className="input" inputMode="decimal" value={living} onChange={(e) => setLiving(e.target.value)} /></Field>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn-primary" onClick={submit} disabled={save.isPending}>Save</button>
    </section>
  )
}

function PlannedForm({ planned, onDone }: { planned?: PlannedExpense; onDone: () => void }) {
  const categories = useCategories().data.filter((c) => c.kind === 'expense' && !c.archived)
  const [name, setName] = useState(planned?.name ?? '')
  const [date, setDate] = useState(planned?.date ?? today())
  const [amount, setAmount] = useState(centsToInput(planned?.amount_cents))
  const [categoryId, setCategoryId] = useState(planned?.category_id ?? '')
  const [error, setError] = useState<string | null>(null)

  const save = useMutate(async (row: Record<string, unknown>) => {
    if (planned) check(await db().from('planned_expenses').update(row).eq('id', planned.id))
    else check(await db().from('planned_expenses').insert(row))
  }, 'Saved')

  function submit() {
    const parsed = plannedSchema.safeParse({ name, date, amount_cents: toCents(amount), category_id: categoryId || null })
    const err = firstError(parsed)
    if (err) return setError(err)
    save.mutate(parsed.data!, { onSuccess: onDone })
  }

  return (
    <Modal title={planned ? 'Edit planned expense' : 'Add planned expense'} onClose={onDone}>
      <div className="space-y-3">
        <Field label="What"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Korea flights" autoFocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount ($)"><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="When"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <Field label="Category">
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" onClick={submit} disabled={save.isPending}>Save</button>
      </div>
    </Modal>
  )
}
