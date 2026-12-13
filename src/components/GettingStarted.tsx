import { Link } from 'react-router-dom'
import { useAccounts, useBudgets, useFunds, useRules, useSettings, useSnapshots } from '../lib/data'

/** Setup checklist. Each step ticks itself off from your data and links to where it is done. Hides when finished. */
export function GettingStarted() {
  const accounts = useAccounts().data
  const snaps = useSnapshots().data
  const { settings, isLoading } = useSettings()
  const rules = useRules().data
  const budgets = useBudgets().data
  const funds = useFunds().data

  const steps = [
    { done: accounts.length > 0 && snaps.length > 0, to: '/accounts', icon: '💳', title: 'Add your accounts and balances',
      desc: 'Checking, savings, stocks. Click "New account" and enter a starting balance.' },
    { done: Boolean(settings?.first_paycheck_date), to: '/runway', icon: '🛫', title: 'Set up your runway',
      desc: 'First paycheck date, your $5,000 target, and estimated monthly living costs.' },
    { done: rules.length > 0, to: '/recurring', icon: '🔁', title: 'Add your paycheck as a recurring rule',
      desc: 'Use "Add paycheck lines" for net pay, 401(k) and HSA. Rent and subscriptions go here too.' },
    { done: budgets.length > 0, to: '/budgets', icon: '🎯', title: 'Load your monthly plan',
      desc: 'Click "Load starter plan" to fill in your budget sheet, then adjust the numbers.' },
    { done: funds.length > 0, to: '/funds', icon: '🏦', title: 'Create funds for your reserves',
      desc: 'Emergency, Korea, Car Maintenance, Concert / Travel / Hobby. Link each to its savings category.' },
  ]
  if (isLoading || steps.every((s) => s.done)) return null
  const doneCount = steps.filter((s) => s.done).length

  return (
    <details open className="card border-indigo-200 bg-gradient-to-br from-indigo-50 to-white">
      <summary className="flex cursor-pointer select-none items-center justify-between font-semibold">
        <span>👋 Getting started</span>
        <span className="text-xs font-medium text-indigo-600">{doneCount} of {steps.length} done</span>
      </summary>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-indigo-100">
        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={s.to}>
            <Link to={s.to} className={`flex items-start gap-3 rounded-lg border p-2.5 ${s.done ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-white hover:border-indigo-300'}`}>
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${s.done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                {s.done ? '✓' : i + 1}
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-medium ${s.done ? 'text-slate-500 line-through' : ''}`}>{s.icon} {s.title}</span>
                {!s.done && <span className="block text-xs text-slate-500">{s.desc}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </details>
  )
}
