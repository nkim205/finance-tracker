import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useMonth } from '../lib/month'
import { monthLabel, shiftMonth } from '../lib/dates'
import { toggleSign } from '../lib/money'

// ---------- Toast ----------
type ToastKind = 'ok' | 'error'
const ToastContext = createContext<(msg: string, kind?: ToastKind) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: ToastKind }[]>([])
  const push = useCallback((msg: string, kind: ToastKind = 'ok') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, msg, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500)
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg px-4 py-2 text-sm text-white shadow-lg ${t.kind === 'error' ? 'bg-red-600' : 'bg-slate-900'}`}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// ---------- Modal (bottom sheet on mobile, centered on desktop) ----------
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 pb-8 shadow-xl md:max-w-md md:rounded-2xl md:pb-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="px-2 text-2xl leading-none text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

// ---------- Form bits ----------
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

export function Segmented<T extends string>({
  value, options, onChange,
}: { value: T; options: { value: T; label: string; active?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex w-full rounded-lg bg-slate-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${value === o.value ? (o.active ?? 'bg-white text-slate-900 shadow-sm') : 'text-slate-500'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Small button next to an amount input that flips between a charge and a refund/gift (negative). */
export function SignToggle({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const negative = value.trim().startsWith('-')
  return (
    <button
      type="button"
      className={`btn shrink-0 px-3 ${negative ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : ''}`}
      onClick={() => onChange(toggleSign(value))}
      title="Make this negative: a refund, gift or money received"
      aria-pressed={negative}
    >
      ±
    </button>
  )
}

export function MonthPicker() {
  const { month, setMonth } = useMonth()
  return (
    <div className="inline-flex items-center gap-1">
      <button className="btn px-3" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
      <span className="min-w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
      <button className="btn px-3" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">›</button>
    </div>
  )
}

export function ProgressBar({ value, max, color = '#6366f1', redWhenOver = true }: {
  value: number; max: number; color?: string; redWhenOver?: boolean
}) {
  // no target (max <= 0): show a plain full bar in the category color; red only when over a target
  const over = redWhenOver && max > 0 && value > max
  const pct = max > 0 ? Math.min(100, (Math.max(value, 0) / max) * 100) : value > 0 ? 100 : 0
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: over ? '#dc2626' : color }} />
    </div>
  )
}

/** Page title with an icon, a one-line purpose, an optional "how this works" box, and action buttons on the right. */
export function PageHeader({ title, icon, subtitle, help, children }: {
  title: string; icon?: string; subtitle?: string; help?: ReactNode; children?: ReactNode
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            {icon && <span aria-hidden>{icon}</span>}
            {title}
          </h1>
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      </div>
      {help && <HelpBox>{help}</HelpBox>}
    </div>
  )
}

/** Collapsible explainer. Closed by default so it never gets in the way. */
export function HelpBox({ title = 'How this works', children }: { title?: string; children: ReactNode }) {
  return (
    <details className="group rounded-xl border border-sky-200 bg-sky-50 text-sm text-slate-700">
      <summary className="cursor-pointer select-none px-3 py-2 font-medium text-sky-800 marker:content-none">
        <span aria-hidden>💡 </span>{title} <span className="text-xs text-sky-600 group-open:hidden">(tap to open)</span>
      </summary>
      <div className="space-y-2 px-3 pb-3 [&_b]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">{children}</div>
    </details>
  )
}

/** A titled card with a short description of what it shows. */
export function Section({ title, icon, subtitle, accent = 'slate', right, children }: {
  title: string; icon?: string; subtitle?: string; accent?: Accent; right?: ReactNode; children: ReactNode
}) {
  return (
    <section className={`card border-t-4 ${accents[accent].top}`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">{icon && <span aria-hidden>{icon}</span>}{title}</h2>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

const badgeColors: Record<Accent, string> = {
  green: 'bg-emerald-100 text-emerald-700', red: 'bg-rose-100 text-rose-700', indigo: 'bg-indigo-100 text-indigo-700',
  amber: 'bg-amber-100 text-amber-800', sky: 'bg-sky-100 text-sky-700', violet: 'bg-violet-100 text-violet-700',
  slate: 'bg-slate-100 text-slate-600',
}
export function Badge({ color = 'slate', children }: { color?: Accent; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${badgeColors[color]}`}>{children}</span>
}

/** Color used for each kind of money, consistent across the whole app. */
export const kindAccent: Record<string, Accent> = { expense: 'red', income: 'green', savings: 'indigo', transfer: 'slate' }

export type Accent = 'green' | 'red' | 'indigo' | 'amber' | 'sky' | 'violet' | 'slate'
export const accents: Record<Accent, { top: string; left: string; label: string; value: string }> = {
  green: { top: 'border-t-emerald-500', left: 'border-l-emerald-500', label: 'text-emerald-700', value: 'text-emerald-600' },
  red: { top: 'border-t-rose-500', left: 'border-l-rose-500', label: 'text-rose-700', value: 'text-rose-600' },
  indigo: { top: 'border-t-indigo-500', left: 'border-l-indigo-500', label: 'text-indigo-700', value: 'text-indigo-600' },
  amber: { top: 'border-t-amber-500', left: 'border-l-amber-500', label: 'text-amber-700', value: 'text-amber-600' },
  sky: { top: 'border-t-sky-500', left: 'border-l-sky-500', label: 'text-sky-700', value: 'text-sky-600' },
  violet: { top: 'border-t-violet-500', left: 'border-l-violet-500', label: 'text-violet-700', value: 'text-violet-600' },
  slate: { top: 'border-t-slate-300', left: 'border-l-slate-300', label: 'text-slate-500', value: 'text-slate-900' },
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-slate-500">{children}</p>
}

/** A number card with a colored edge. `help` is a plain-English definition shown under the number. */
export function Stat({ label, value, sub, tone, accent = 'slate', help }: {
  label: string; value: string; sub?: string; tone?: 'bad' | 'good'; accent?: Accent; help?: string
}) {
  const a = accents[accent]
  return (
    <div className={`card border-l-4 ${a.left}`}>
      <div className={`text-xs font-semibold uppercase tracking-wide ${a.label}`}>{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone === 'bad' ? 'text-red-600' : tone === 'good' ? 'text-emerald-600' : a.value}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
      {help && <div className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] leading-snug text-slate-400">{help}</div>}
    </div>
  )
}
