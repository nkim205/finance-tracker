import { Link } from 'react-router-dom'
import { PageHeader } from '../components/ui'
import { db } from '../lib/supabase'

const links = [
  { to: '/runway', icon: '🛫', label: 'Runway', desc: 'How much will be left when your first paycheck lands', color: 'border-l-sky-500' },
  { to: '/recurring', icon: '🔁', label: 'Recurring', desc: 'Paychecks, rent, and other repeating items', color: 'border-l-violet-500' },
  { to: '/accounts', icon: '💳', label: 'Accounts & net worth', desc: 'Record balances and see your net worth', color: 'border-l-emerald-500' },
  { to: '/settings', icon: '⚙️', label: 'Settings', desc: 'Categories, extra-paycheck split, export your data', color: 'border-l-slate-400' },
]

export default function More() {
  return (
    <div className="space-y-3">
      <PageHeader title="More" icon="☰" subtitle="Everything that is not in the bottom tabs" />
      {links.map((l) => (
        <Link key={l.to} to={l.to} className={`card flex items-center gap-3 border-l-4 ${l.color} hover:bg-slate-50`}>
          <span className="text-2xl" aria-hidden>{l.icon}</span>
          <span>
            <span className="block font-medium">{l.label}</span>
            <span className="block text-sm text-slate-500">{l.desc}</span>
          </span>
        </Link>
      ))}
      <button className="btn w-full" onClick={() => db().auth.signOut()}>Sign out</button>
    </div>
  )
}
