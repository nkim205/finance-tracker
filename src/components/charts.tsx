import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatCents } from '../lib/money'
import { longDate, shortMonthLabel } from '../lib/dates'

const axis = (v: number) => (Math.abs(v) >= 100_000 ? `$${Math.round(v / 100_000) / 10}k` : `$${Math.round(v / 100)}`)
const tip = (v: unknown) => formatCents(Number(v))

export function IncomeSpendingChart({ data }: { data: { month: string; income: number; spending: number; savings: number }[] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <BarChart data={data.map((d) => ({ ...d, label: shortMonthLabel(d.month) }))}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" fontSize={12} />
          <YAxis tickFormatter={axis} fontSize={12} width={48} />
          <Tooltip formatter={tip} />
          <Legend />
          <Bar dataKey="income" name="Income" fill="#16a34a" radius={[3, 3, 0, 0]} />
          <Bar dataKey="spending" name="Spending" fill="#ef4444" radius={[3, 3, 0, 0]} />
          <Bar dataKey="savings" name="Savings" fill="#6366f1" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function NetWorthChart({ data }: { data: { date: string; netWorth: number }[] }) {
  if (data.length === 0) return <p className="py-6 text-center text-sm text-slate-500">Record account balances to see net worth.</p>
  return (
    <div className="h-56">
      <ResponsiveContainer>
        <LineChart data={data.map((d) => ({ ...d, label: longDate(d.date) }))}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" fontSize={12} minTickGap={32} />
          <YAxis tickFormatter={axis} fontSize={12} width={48} domain={['auto', 'auto']} />
          <Tooltip formatter={tip} />
          <Line type="monotone" dataKey="netWorth" name="Net worth" stroke="#6366f1" strokeWidth={2} dot={data.length < 20} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function RunwayChart({ data, target }: { data: { date: string; balance: number }[]; target: number }) {
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <LineChart data={data.map((d) => ({ ...d, label: longDate(d.date) }))}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" fontSize={12} minTickGap={40} />
          <YAxis tickFormatter={axis} fontSize={12} width={48} domain={['auto', 'auto']} />
          <Tooltip formatter={tip} />
          <ReferenceLine y={target} stroke="#16a34a" strokeDasharray="5 5" label={{ value: 'Target', fontSize: 12, fill: '#16a34a', position: 'insideTopRight' }} />
          <Line type="monotone" dataKey="balance" name="Projected balance" stroke="#6366f1" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
