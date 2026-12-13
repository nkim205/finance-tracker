import { useState } from 'react'
import { Field, Modal } from './ui'
import { useFunds, useMutate, useSettings } from '../lib/data'
import { check, db } from '../lib/supabase'
import { formatCents, toCents } from '../lib/money'
import { suggestSplit, type ExtraPaycheckInfo } from '../lib/extraPaycheck'
import { today } from '../lib/dates'
import type { ExtraAllocation } from '../lib/types'

type Row = { label: string; fund_id: string | null; amount: string }

/** Shows the extra (3rd) paycheck of a month and lets the user assign it to funds / purchases. */
export function ExtraPaycheckCard({ month, info, allocations }: { month: string; info: ExtraPaycheckInfo; allocations: ExtraAllocation[] }) {
  const [open, setOpen] = useState(false)
  const funds = useFunds().data
  const remove = useMutate(async (a: ExtraAllocation) => {
    check(await db().from('extra_allocations').delete().eq('id', a.id))
    if (a.fund_entry_id) check(await db().from('fund_entries').delete().eq('id', a.fund_entry_id))
  })

  return (
    <div className="card border-amber-300 bg-amber-50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-amber-700">Extra paycheck</div>
          <div className="text-lg font-bold">
            {formatCents(info.extraTotal)}{' '}
            <span className="text-sm font-medium text-amber-800">
              {info.unallocated > 0 ? `· ${formatCents(info.unallocated)} unallocated` : '· fully allocated'}
            </span>
          </div>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)} disabled={info.unallocated <= 0}>Allocate</button>
      </div>
      {allocations.length > 0 && (
        <ul className="mt-3 divide-y divide-amber-200 text-sm">
          {allocations.map((a) => (
            <li key={a.id} className="flex items-center justify-between py-1.5">
              <span>{a.label}{a.fund_id ? ` → ${funds.find((f) => f.id === a.fund_id)?.name ?? 'fund'}` : ''}</span>
              <span className="flex items-center gap-3">
                {formatCents(a.amount_cents)}
                <button className="text-xs text-red-600" onClick={() => window.confirm('Remove this allocation?') && remove.mutate(a)}>Remove</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && <AllocateModal month={month} unallocated={info.unallocated} onClose={() => setOpen(false)} />}
    </div>
  )
}

function AllocateModal({ month, unallocated, onClose }: { month: string; unallocated: number; onClose: () => void }) {
  const funds = useFunds().data.filter((f) => !f.archived)
  const { settings } = useSettings()
  const [rows, setRows] = useState<Row[]>([{ label: '', fund_id: null, amount: '' }])
  const [error, setError] = useState<string | null>(null)

  const total = rows.reduce((s, r) => s + (toCents(r.amount) ?? 0), 0)
  const patch = (i: number, p: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))

  function applySuggested() {
    const split = settings?.extra_split ?? []
    if (split.length === 0) return setError('No suggested split yet. Set one in Settings.')
    setError(null)
    setRows(suggestSplit(unallocated, split).map((r) => ({ label: r.label, fund_id: r.fund_id, amount: (r.amount_cents / 100).toFixed(2) })))
  }

  const save = useMutate(async (valid: { label: string; fund_id: string | null; cents: number }[]) => {
    for (const r of valid) {
      let entryId: string | null = null
      if (r.fund_id) {
        const res = await db().from('fund_entries').insert({
          fund_id: r.fund_id, date: today(), amount_cents: r.cents, type: 'contribution', note: `Extra paycheck: ${r.label}`,
        }).select('id').single()
        entryId = check(res)!.id as string
      }
      check(await db().from('extra_allocations').insert({
        month, label: r.label, amount_cents: r.cents, fund_id: r.fund_id, fund_entry_id: entryId,
      }))
    }
  }, 'Allocated')

  function submit() {
    const valid = rows
      .map((r) => ({ label: r.label.trim(), fund_id: r.fund_id, cents: toCents(r.amount) ?? 0 }))
      .filter((r) => r.cents > 0)
    if (valid.length === 0) return setError('Enter at least one amount')
    if (valid.some((r) => !r.label)) return setError('Each row needs a label')
    if (valid.reduce((s, r) => s + r.cents, 0) > unallocated) return setError(`That is more than the ${formatCents(unallocated)} left`)
    setError(null)
    save.mutate(valid, { onSuccess: onClose })
  }

  return (
    <Modal title="Allocate extra paycheck" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">{formatCents(unallocated)} left to assign. Rows linked to a fund add a contribution to it.</p>
        <button type="button" className="btn w-full" onClick={applySuggested}>Apply suggested split</button>
        {rows.map((r, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-slate-200 p-2">
            <input className="input" placeholder="Label (e.g. Camera upgrade)" value={r.label} onChange={(e) => patch(i, { label: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <input className="input" inputMode="decimal" placeholder="Amount" value={r.amount} onChange={(e) => patch(i, { amount: e.target.value })} />
              <select className="input" value={r.fund_id ?? ''} onChange={(e) => patch(i, { fund_id: e.target.value || null })}>
                <option value="">No fund</option>
                {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            {rows.length > 1 && <button type="button" className="text-xs text-red-600" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove row</button>}
          </div>
        ))}
        <button type="button" className="btn w-full" onClick={() => setRows([...rows, { label: '', fund_id: null, amount: '' }])}>+ Add row</button>
        <Field label="Total assigned">
          <div className="text-sm font-semibold">{formatCents(total)} of {formatCents(unallocated)}</div>
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" onClick={submit} disabled={save.isPending}>Save allocation</button>
      </div>
    </Modal>
  )
}
