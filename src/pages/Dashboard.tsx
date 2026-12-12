import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Empty, MonthPicker, PageHeader, ProgressBar, Segmented, Stat } from '../components/ui'
import { IncomeSpendingChart, NetWorthChart } from '../components/charts'
import { ExtraPaycheckCard } from '../components/ExtraPaycheckCard'
import { useAccounts, useAllocations, useBudgets, useCategories, useSettings, useSnapshots, useTransactions } from '../lib/data'
import { monthEnd, monthsEndingAt, shiftMonth, today, dayLabel } from '../lib/dates'
import { formatCents } from '../lib/money'
import { inMonth, monthlySeries, spendingByCategory, summarize, topExpenses } from '../lib/stats'
import { extraPaycheck } from '../lib/extraPaycheck'
import { netWorthSeries } from '../lib/networth'
import { useMonth } from '../lib/month'
import { useRunway } from '../lib/useRunway'

export default function Dashboard() {
  const { month } = useMonth()
  const [excludeOneTime, setExcludeOneTime] = useState(false)
  const [range, setRange] = useState<'6' | '12'>('6')

  // one ranged query: the selected month plus the 11 before it
  const txs = useTransactions(shiftMonth(month, -11), monthEnd(month)).data
  const categories = useCategories().data
  const budgets = useBudgets().data
  const accounts = useAccounts().data
  const snaps = useSnapshots().data
  const allocations = useAllocations().data
  const { settings } = useSettings()
  const runway = useRunway()

  const monthTxs = useMemo(() => inMonth(txs, month), [txs, month])
  const s = summarize(monthTxs, { excludeOneTime })
  const extra = extraPaycheck(monthTxs, allocations.filter((a) => a.month === month))

  const spent = spendingByCategory(monthTxs)
  const targets = new Map(budgets.filter((b) => b.month === month).map((b) => [b.category_id, b.target_cents]))
  const rows = [
    ...categories.filter((c) => c.kind === 'expense' && (spent.has(c.id) || targets.has(c.id))).map((c) => ({
      id: c.id, name: c.name, color: c.color, spent: spent.get(c.id) ?? 0, target: targets.get(c.id) ?? 0,
    })),
    ...(spent.has('') ? [{ id: '', name: 'Uncategorized', color: '#94a3b8', spent: spent.get('') ?? 0, target: 0 }] : []),
  ].sort((a, b) => b.spent - a.spent)

  const series = monthlySeries(txs, monthsEndingAt(month, Number(range)), { excludeOneTime })
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Uncategorized'
  const showRunway = runway && settings?.first_paycheck_date && settings.first_paycheck_date >= today()

  return (
    <div className="space-y-4">
      <PageHeader title="Dashboard">
        <MonthPicker />
      </PageHeader>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={excludeOneTime} onChange={(e) => setExcludeOneTime(e.target.checked)} />
        Exclude one-time income (bonus / other)
      </label>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Income"
          value={formatCents(s.income, { whole: true })}
          sub={`incl. ${formatCents(s.payrollSavings, { whole: true })} payroll savings${s.bonus || s.other ? ` · Bonus ${formatCents(s.bonus, { whole: true })} · Other ${formatCents(s.other, { whole: true })}` : ''}`}
        />
        <Stat label="Spending" value={formatCents(s.spending, { whole: true })} />
        <Stat label="Savings" value={formatCents(s.savings, { whole: true })} />
        <Stat label="Savings rate" value={s.savingsRate == null ? '—' : `${Math.round(s.savingsRate * 100)}%`} />
      </div>

      {extra.extraTotal > 0 && <ExtraPaycheckCard month={month} info={extra} allocations={allocations.filter((a) => a.month === month)} />}

      {showRunway && (
        <Link to="/runway" className="card block hover:bg-slate-50">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Runway to first paycheck</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="text-2xl font-bold">{formatCents(runway.result.projected, { whole: true })}</span>
            <span className="text-sm text-slate-500">projected leftover vs {formatCents(settings!.runway_target_cents, { whole: true })} target</span>
          </div>
          <div className={`text-sm font-medium ${runway.result.safeToSpend >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {runway.result.safeToSpend >= 0
              ? `${formatCents(runway.result.safeToSpend, { whole: true })} safe to spend`
              : `${formatCents(-runway.result.safeToSpend, { whole: true })} short of target`}
          </div>
        </Link>
      )}

      <section className="card">
        <h2 className="mb-3 font-semibold">Spending by category</h2>
        {rows.length === 0 ? <Empty>No spending this month.</Empty> : (
          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r.id || 'none'}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{r.name}</span>
                  <span className={r.target > 0 && r.spent > r.target ? 'font-medium text-red-600' : ''}>
                    {formatCents(r.spent, { whole: true })}
                    {r.target > 0 && <span className="text-slate-500"> / {formatCents(r.target, { whole: true })}</span>}
                  </span>
                </div>
                <ProgressBar value={r.spent} max={r.target} color={r.color} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Biggest expenses</h2>
        {topExpenses(monthTxs).length === 0 ? <Empty>Nothing yet.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {topExpenses(monthTxs).map((t) => (
              <li key={t.id} className="flex justify-between py-2 text-sm">
                <span>{t.note || catName(t.category_id)} <span className="text-slate-400">· {dayLabel(t.date)}</span></span>
                <span className="font-medium">{formatCents(t.amount_cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-semibold">Income vs spending vs savings</h2>
          <div className="w-32">
            <Segmented value={range} onChange={setRange} options={[{ value: '6', label: '6 mo' }, { value: '12', label: '12 mo' }]} />
          </div>
        </div>
        <IncomeSpendingChart data={series} />
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Net worth</h2>
        <NetWorthChart data={netWorthSeries(snaps, accounts)} />
      </section>
    </div>
  )
}
