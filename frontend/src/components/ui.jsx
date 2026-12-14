export function Card({ title, children, className = '', right }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-5 ${className}`}>
      {title && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
          {right}
        </div>
      )}
      {children}
    </section>
  )
}

const badgeColors = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  gray: 'bg-slate-100 text-slate-600 ring-slate-200',
}

export function Badge({ color = 'gray', children }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${badgeColors[color]}`}
    >
      {children}
    </span>
  )
}

export function ActionBadge({ action }) {
  return action === 'AUTO_HANDLE' ? <Badge color="green">AUTO-HANDLE</Badge> : <Badge color="amber">ESCALATE</Badge>
}

export function Stat({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  )
}

export function Bar({ value, max = 1, color = 'bg-sky-500' }) {
  const width = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className="h-2 w-full rounded-full bg-slate-100">
      <div className={`h-2 rounded-full ${color}`} style={{ width: `${width}%` }} />
    </div>
  )
}

export const pct = (n) => `${((n || 0) * 100).toFixed(1)}%`

export function ErrorBox({ message }) {
  return <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{message}</div>
}
