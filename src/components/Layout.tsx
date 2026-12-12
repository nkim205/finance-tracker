import { NavLink, Outlet } from 'react-router-dom'
import { useMonth } from '../lib/month'
import { useEnsureMonth } from '../lib/useEnsureMonth'
import { QuickAdd } from './QuickAdd'
import { db } from '../lib/supabase'

const mobileTabs = [
  { to: '/', label: 'Home', end: true },
  { to: '/activity', label: 'Activity' },
  { to: '/budgets', label: 'Budgets' },
  { to: '/funds', label: 'Funds' },
  { to: '/more', label: 'More' },
]

const sidebar = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/activity', label: 'Transactions' },
  { to: '/budgets', label: 'Budgets' },
  { to: '/funds', label: 'Funds' },
  { to: '/runway', label: 'Runway' },
  { to: '/recurring', label: 'Recurring' },
  { to: '/accounts', label: 'Accounts' },
  { to: '/settings', label: 'Settings' },
]

export function Layout() {
  const { month } = useMonth()
  useEnsureMonth(month)

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white p-4 md:block">
        <div className="mb-6 text-lg font-bold">Finance Tracker</div>
        <nav className="space-y-1">
          {sidebar.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        <button className="mt-6 px-3 text-sm text-slate-500 hover:text-slate-800" onClick={() => db().auth.signOut()}>
          Sign out
        </button>
      </aside>

      <main className="mx-auto w-full max-w-4xl flex-1 p-4 pb-32 md:pb-8">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {mobileTabs.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => `py-3 text-center text-xs font-medium ${isActive ? 'text-indigo-600' : 'text-slate-500'}`}
          >
            {n.label}
          </NavLink>
        ))}
      </nav>

      <QuickAdd />
    </div>
  )
}
