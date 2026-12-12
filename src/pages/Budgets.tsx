import { useEffect, useState } from 'react'
import { MonthPicker, PageHeader, ProgressBar, Section, Stat } from '../components/ui'
import { useAuth } from '../lib/auth'
import {
  saveSettings, useBudgets, useCategories, useFundEntries, useFunds, useMutate, useSettings, useTransactions,
} from '../lib/data'
import { check, db } from '../lib/supabase'
import { monthEnd, shiftMonth } from '../lib/dates'
import { centsToInput, formatCents, toCents } from '../lib/money'
import { buffer, STARTER_PLAN } from '../lib/plan'
import { contributionsInMonth } from '../lib/funds'
import { savingsByCategory, spendingByCategory } from '../lib/stats'
import { useMonth } from '../lib/month'
import type { Category } from '../lib/types'

export default function Budgets() {
  const { month } = useMonth()
  const { session } = useAuth()
  const categories = useCategories().data.filter((c) => !c.archived && c.kind !== 'income')
  const budgets = useBudgets().data
  const txs = useTransactions(month, monthEnd(month)).data
  const funds = useFunds().data
  const entries = useFundEntries().data
  const { settings } = useSettings()

  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [income, setIncome] = useState('')

  // sync inputs from the server when the month or saved data changes
  useEffect(() => {
    const d: Record<string, string> = {}
    for (const b of budgets) if (b.month === month) d[b.category_id] = centsToInput(b.target_cents)
    setDrafts(d)
  }, [budgets, month])
  useEffect(() => { if (settings) setIncome(centsToInput(settings.plan_income_cents)) }, [settings])

  const setTarget = useMutate(async (v: { categoryId: string; cents: number }) => {
    if (v.cents <= 0) {
      check(await db().from('budgets').delete().eq('month', month).eq('category_id', v.categoryId))
    } else {
      check(await db().from('budgets').upsert(
        { month, category_id: v.categoryId, target_cents: v.cents },
        { onConflict: 'user_id,month,category_id' },
      ))
    }
  })

  const fill = useMutate(async (rows: { category_id: string; target_cents: number }[]) => {
    if (rows.length === 0) return
    check(await db().from('budgets').upsert(
      rows.map((r) => ({ month, ...r })),
      { onConflict: 'user_id,month,category_id' },
    ))
  }, 'Targets filled')

  const saveIncome = useMutate(async (cents: number) => saveSettings(session!.user.id, { plan_income_cents: cents }))

  const targetOf = (id: string) => toCents(drafts[id] ?? '') ?? 0
  const empty = (id: string) => targetOf(id) <= 0

  function copyLast() {
    const prev = budgets.filter((b) => b.month === shiftMonth(month, -1))
    fill.mutate(prev.filter((b) => empty(b.category_id) && categories.some((c) => c.id === b.category_id))
      .map((b) => ({ category_id: b.category_id, target_cents: b.target_cents })))
  }

  function loadStarter() {
    fill.mutate(categories
      .filter((c) => STARTER_PLAN[c.name] && empty(c.id))
      .map((c) => ({ category_id: c.id, target_cents: STARTER_PLAN[c.name] * 100 })))
  }

  const spent = spendingByCategory(txs)
  const saved = savingsByCategory(txs)
  const actual = (c: Category) => {
    if (c.kind === 'expense') return spent.get(c.id) ?? 0
    // savings: whichever is larger, savings transactions or contributions to the linked fund (avoids double counting)
    const fund = funds.find((f) => f.category_id === c.id && !f.archived)
    const fromFund = fund ? contributionsInMonth(entries.filter((e) => e.fund_id === fund.id), month) : 0
    return Math.max(saved.get(c.id) ?? 0, fromFund)
  }

  const planIncome = toCents(income) ?? settings?.plan_income_cents ?? 0
  const totalTargets = categories.reduce((s, c) => s + targetOf(c.id), 0)
  const totalActual = categories.reduce((s, c) => s + actual(c), 0)
  const left = buffer(planIncome, categories.map((c) => targetOf(c.id)))

  const section = (title: string, kind: Category['kind']) => (
    <Section
      title={title} icon={kind === 'expense' ? '🛒' : '🏦'} accent={kind === 'expense' ? 'red' : 'indigo'}
      subtitle={kind === 'expense'
        ? 'Type a monthly target in the box on the right. The bar shows how much you have spent; it turns red when you go over.'
        : 'Money you set aside each month (reserves, retirement). These come out of your paycheck like any other category.'}
    >
      <div className="space-y-4">
        {categories.filter((c) => c.kind === kind).map((c) => {
          const a = actual(c)
          const t = targetOf(c.id)
          return (
            <div key={c.id}>
              <div className="mb-1 flex items-center gap-3">
                <span className="flex-1 text-sm font-medium">{c.name}</span>
                <span className={`text-xs ${t > 0 && a > t && kind === 'expense' ? 'text-red-600' : 'text-slate-500'}`}>
                  {formatCents(a, { whole: true })} {kind === 'expense' ? 'spent' : 'saved'}
                </span>
                <div className="relative w-28">
                  <span className="pointer-events-none absolute left-3 top-2 text-slate-400">$</span>
                  <input
                    className="input pl-6 text-right"
                    inputMode="decimal"
                    placeholder="0"
                    value={drafts[c.id] ?? ''}
                    onChange={(e) => setDrafts({ ...drafts, [c.id]: e.target.value })}
                    onBlur={() => {
                      const cents = toCents(drafts[c.id] ?? '') ?? 0
                      const current = budgets.find((b) => b.month === month && b.category_id === c.id)?.target_cents ?? 0
                      if (cents !== current) setTarget.mutate({ categoryId: c.id, cents })
                    }}
                    aria-label={`${c.name} target`}
                  />
                </div>
              </div>
              <ProgressBar value={a} max={t} color={c.color} redWhenOver={kind === 'expense'} />
            </div>
          )
        })}
      </div>
    </Section>
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title="Budgets" icon="🎯" subtitle="Your monthly plan vs what actually happened"
        help={
          <>
            <p>This is your paycheck plan for the selected month. Each category gets a target; whatever is left over is your <b>buffer</b>.</p>
            <ul>
              <li><b>Planned income</b>: what you expect to receive this month (2 paychecks = $5,436). Edit it right in the box.</li>
              <li><b>Targets</b>: the sum of every target below. <b>Buffer</b> = planned income − targets (green = money unassigned, red = over-planned).</li>
              <li>Targets save automatically when you click out of the box. Clear a box (or enter 0) to remove its target.</li>
              <li><b>Load starter plan</b> fills in your budget-sheet numbers for any empty boxes. <b>Copy last month</b> does the same from last month's targets. Neither overwrites numbers you already typed.</li>
              <li>Savings lines show what you actually saved vs the target, including contributions to a linked fund.</li>
            </ul>
          </>
        }
      >
        <MonthPicker />
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card border-l-4 border-l-emerald-500">
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Planned income</div>
          <input
            className="input mt-1" inputMode="decimal" value={income} aria-label="Planned income"
            onChange={(e) => setIncome(e.target.value)}
            onBlur={() => { const c = toCents(income); if (c != null && c !== settings?.plan_income_cents) saveIncome.mutate(c) }}
          />
          <div className="mt-1 text-xs text-slate-500">e.g. 2 paychecks</div>
        </div>
        <Stat label="Targets" accent="indigo" value={formatCents(totalTargets, { whole: true })} sub={`${formatCents(totalActual, { whole: true })} actual so far`} />
        <Stat label="Buffer" accent="amber" value={formatCents(left, { whole: true })} tone={left < 0 ? 'bad' : 'good'} sub="planned income − targets" />
        <div className="card flex flex-col gap-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Quick fill</div>
          <button className="btn" onClick={copyLast} disabled={fill.isPending} title="Copy targets from last month into empty boxes">📋 Copy last month</button>
          <button className="btn" onClick={loadStarter} disabled={fill.isPending} title="Fill empty boxes with your budget-sheet numbers">✨ Load starter plan</button>
        </div>
      </div>

      {section('Expenses', 'expense')}
      {section('Savings and reserves', 'savings')}
    </div>
  )
}
