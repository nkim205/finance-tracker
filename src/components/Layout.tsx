import { NavLink, Outlet } from 'react-router-dom'
import { useMonth } from '../lib/month'
import { useEnsureMonth } from '../lib/useEnsureMonth'
import { QuickAdd } from './QuickAdd'
import { db } from '../lib/supabase'

const mobileTabs = [
  { to: '/', label: 'Home', icon: '🏠', end: true },
  { to: '/activity', label: 'Activity', icon: '🧾' },
  { to: '/budgets', label: 'Budgets', icon: '🎯' },
  { to: '/funds', label: 'Funds', icon: '🏦' },
  { to: '/more', label: 'More', icon: '☰' },
]

// Grouped so it is clear where things live
const sidebar = [
  {
    heading: 'Track',
    items: [
      { to: '/', label: 'Dashboard', icon: '🏠', hint: 'This month at a glance', end: true },
      { to: '/activity', label: 'Transactions', icon: '🧾', hint: 'Every expense, income, saving' },
    ],
  },
  {
    heading: 'Plan',
    items: [
      { to: '/budgets', label: 'Budgets', icon: '🎯', hint: 'Monthly plan vs actual' },
      { to: '/funds', label: 'Funds', icon: '🏦', hint: 'Savings buckets + interest' },
      { to: '/runway', label: 'Runway', icon: '🛫', hint: 'Money left before 1st paycheck' },
      { to: '/recurring', label: 'Recurring', icon: '🔁', hint: 'Paychecks, rent, subscriptions' },
    ],
  },
  {
    heading: 'Manage',
    items: [
      { to: '/accounts', label: 'Accounts', icon: '💳', hint: 'Balances and net worth' },
      { to: '/settings', label: 'Settings', icon: '⚙️', hint: 'Categories, export' },
    ],
  },
]

export function Layout() {
  const { month } = useMonth()
  useEnsureMonth(month)

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white/80 p-4 backdrop-blur md:sticky md:top-0 md:block md:h-screen md:self-start md:overflow-y-auto">
        <div className="mb-6 flex items-center gap-2 text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">$</span>
          Finance Tracker
        </div>
        {sidebar.map((g) => (
          <nav key={g.heading} className="mb-5">
            <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.heading}</div>
            <div className="space-y-0.5">
              {g.items.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  title={n.hint}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`
                  }
                >
                  <span aria-hidden className="w-5 text-center">{n.icon}</span>
                  <span>
                    <span className="block leading-tight">{n.label}</span>
                  </span>
                </NavLink>
              ))}
            </div>
          </nav>
        ))}
        <button className="px-3 text-sm text-slate-500 hover:text-slate-800" onClick={() => db().auth.signOut()}>
          Sign out
        </button>
      </aside>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-4 p-4 pb-32 md:pb-8">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {mobileTabs.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? 'text-indigo-600' : 'text-slate-500'}`}
          >
            <span aria-hidden className="text-lg leading-none">{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>

      <QuickAdd />
    </div>
  )
}
