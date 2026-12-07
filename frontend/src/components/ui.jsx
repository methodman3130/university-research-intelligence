/**
 * Shared interface primitives.
 *
 * The pages had grown their own one-off styling -- raw `text-blue-700`,
 * `text-purple-700` and `text-green-700` picked per page, three different
 * card radii, and loading states that were a bare sentence. That reads as
 * a prototype. These primitives give every page the same vertical rhythm,
 * the same border and radius, and one semantic colour vocabulary tied to
 * UC's forest green rather than Tailwind's default palette.
 */

const TONES = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  brand: "bg-uc-50 text-uc-800 ring-uc-200",
  positive: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  caution: "bg-amber-50 text-amber-900 ring-amber-200",
  critical: "bg-red-50 text-red-800 ring-red-200",
  info: "bg-sky-50 text-sky-900 ring-sky-200",
}

export function Badge({ tone = "neutral", children, title }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES[tone] || TONES.neutral}`}
    >
      {children}
    </span>
  )
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
      <div className="min-w-0">
        <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            {subtitle}
          </p>
        )}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </header>
  )
}

export function Card({ children, className = "" }) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      {children}
    </div>
  )
}

export function Stat({ label, value, hint, tone = "default" }) {
  const valueColor = tone === "critical" && value ? "text-red-700" : "text-slate-900"
  return (
    <Card className="p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-black tabular-nums ${valueColor}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </Card>
  )
}

export function Button({ variant = "primary", className = "", ...props }) {
  const styles = {
    primary: "bg-uc-800 text-white hover:bg-uc-900 disabled:opacity-50",
    secondary: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    ghost: "text-uc-800 hover:bg-uc-50",
  }
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${styles[variant]} ${className}`}
    />
  )
}

/** Skeleton rows, not a "Loadingâ¦" sentence: the page keeps its shape
 *  while data arrives instead of collapsing and jumping. */
export function Skeleton({ rows = 3 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
          <div className="mt-3 h-4 w-2/3 animate-pulse rounded bg-slate-200" />
          <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-slate-100" />
        </div>
      ))}
      <span className="sr-only">Loadingâ¦</span>
    </div>
  )
}

export function EmptyState({ title, children }) {
  return (
    <Card className="p-10 text-center">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      {children && <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">{children}</p>}
    </Card>
  )
}

export function ErrorNote({ children, onRetry }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4">
      <p className="text-sm text-red-800">{children}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-semibold text-red-800 hover:bg-red-50"
        >
          Try again
        </button>
      )}
    </div>
  )
}
