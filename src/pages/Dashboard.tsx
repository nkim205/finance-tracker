import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Empty, MonthPicker, PageHeader, ProgressBar, Section, Segmented, Stat } from '../components/ui'
import { IncomeSpendingChart, NetWorthChart } from '../components/charts'
import { ExtraPaycheckCard } from '../components/ExtraPaycheckCard'
import { GettingStarted } from '../components/GettingStarted'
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
  const overCount = rows.filter((r) => r.target > 0 && r.spent > r.target).length

  return (
    <div className="space-y-4">
      <PageHeader
        title="Dashboard" icon="🏠" subtitle="Where you stand this month"
        help={
          <>
            <p>Use the arrows to change month. Everything on this page is for that month only (except the charts at the bottom).</p>
            <ul>
              <li><b>Income</b> is your income transactions <i>plus</i> payroll savings (401k/HSA). Your paycheck only deposits net pay, so adding the payroll deductions back keeps income − spending − savings consistent.</li>
              <li><b>Spending</b> bars turn red when you go over the target you set on the Budgets page.</li>
              <li><b>Savings rate</b> = savings ÷ income.</li>
              <li>Tap the <b>+ Add</b> button (bottom right) any time to log something. Transfers between your own accounts are ignored everywhere.</li>
            </ul>
          </>
        }
      >
        <MonthPicker />
      </PageHeader>

      <GettingStarted />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/70 px-3 py-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={excludeOneTime} onChange={(e) => setExcludeOneTime(e.target.checked)} />
          Exclude one-time income (bonus / other)
        </label>
        {excludeOneTime && <Badge color="amber">one-time income hidden</Badge>}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Income" accent="green" value={formatCents(s.income, { whole: true })}
          sub={`incl. ${formatCents(s.payrollSavings, { whole: true })} payroll savings`}
          help={s.bonus || s.other ? `Bonus ${formatCents(s.bonus, { whole: true })} · Other ${formatCents(s.other, { whole: true })}` : 'Money coming in'}
        />
        <Stat label="Spending" accent="red" value={formatCents(s.spending, { whole: true })} help="Everything you spent" />
        <Stat label="Savings" accent="indigo" value={formatCents(s.savings, { whole: true })} help="401k, HSA, reserves, stocks" />
        <Stat label="Savings rate" accent="amber" value={s.savingsRate == null ? '—' : `${Math.round(s.savingsRate * 100)}%`} help="Savings ÷ income" />
      </div>

      {extra.extraTotal > 0 && <ExtraPaycheckCard month={month} info={extra} allocations={allocations.filter((a) => a.month === month)} />}

      {showRunway && (
        <Link to="/runway" className="card block border-l-4 border-l-sky-500 hover:bg-slate-50">
          <div className="text-xs font-semibold uppercase tracking-wide text-sky-700">🛫 Runway to first paycheck <span className="font-normal normal-case text-slate-400">· tap for details</span></div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="text-2xl font-bold">{formatCents(runway.result.projected, { whole: true })}</span>
            <span className="text-sm text-slate-500">projected leftover · target {formatCents(settings!.runway_target_cents, { whole: true })}</span>
          </div>
          <div className={`text-sm font-medium ${runway.result.safeToSpend >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {runway.result.safeToSpend >= 0
              ? `✅ ${formatCents(runway.result.safeToSpend, { whole: true })} safe to spend`
              : `⚠️ ${formatCents(-runway.result.safeToSpend, { whole: true })} short of target`}
          </div>
        </Link>
      )}

      <Section
        title="Spending by category" icon="🛒" accent="red"
        subtitle="Bar = spent so far. Grey number = your budget target. Red means over budget."
        right={overCount > 0 ? <Badge color="red">{overCount} over budget</Badge> : rows.length > 0 ? <Badge color="green">on track</Badge> : undefined}
      >
        {rows.length === 0 ? <Empty>No spending this month yet. Tap + Add to log your first expense.</Empty> : (
          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r.id || 'none'}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />{r.name}</span>
                  <span className={r.target > 0 && r.spent > r.target ? 'font-medium text-red-600' : ''}>
                    {formatCents(r.spent, { whole: true })}
                    {r.target > 0 && <span className="text-slate-400"> / {formatCents(r.target, { whole: true })}</span>}
                  </span>
                </div>
                <ProgressBar value={r.spent} max={r.target} color={r.color} />
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Biggest expenses" icon="💸" accent="amber" subtitle="Your five largest purchases this month">
        {topExpenses(monthTxs).length === 0 ? <Empty>Nothing yet.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {topExpenses(monthTxs).map((t, i) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">{i + 1}</span>
                  <span className="truncate">{t.note || catName(t.category_id)} <span className="text-slate-400">· {dayLabel(t.date)}</span></span>
                </span>
                <span className="font-semibold text-rose-600">{formatCents(t.amount_cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Income vs spending vs savings" icon="📊" accent="indigo"
        subtitle="Green = income, red = spending, purple = savings. Ends at the month you picked."
        right={<div className="w-32"><Segmented value={range} onChange={setRange} options={[{ value: '6', label: '6 mo' }, { value: '12', label: '12 mo' }]} /></div>}
      >
        <IncomeSpendingChart data={series} />
      </Section>

      <Section title="Net worth" icon="📈" accent="green" subtitle="Assets minus debts, from the balances you record on the Accounts page">
        <NetWorthChart data={netWorthSeries(snaps, accounts)} />
      </Section>
    </div>
  )
}
