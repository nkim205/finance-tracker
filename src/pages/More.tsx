import { Link } from 'react-router-dom'
import { PageHeader } from '../components/ui'
import { db } from '../lib/supabase'

const links = [
  { to: '/runway', label: 'Runway', desc: 'Pre-paycheck projection vs your target' },
  { to: '/recurring', label: 'Recurring', desc: 'Paychecks, rent, and other repeating items' },
  { to: '/accounts', label: 'Accounts & net worth', desc: 'Balances and snapshots' },
  { to: '/settings', label: 'Settings', desc: 'Categories, plan, export' },
]

export default function More() {
  return (
    <div className="space-y-3">
      <PageHeader title="More" />
      {links.map((l) => (
        <Link key={l.to} to={l.to} className="card block hover:bg-slate-50">
          <div className="font-medium">{l.label}</div>
          <div className="text-sm text-slate-500">{l.desc}</div>
        </Link>
      ))}
      <button className="btn w-full" onClick={() => db().auth.signOut()}>Sign out</button>
    </div>
  )
}
