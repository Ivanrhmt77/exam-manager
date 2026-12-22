import { Link } from "react-router"
import { ArrowRight, type LucideIcon } from "lucide-react"

type StatCardProps = {
  icon: LucideIcon
  label: string
  value: number | string
  hint?: string
  to?: string
}

export default function StatCard({ icon: Icon, label, value, hint, to }: StatCardProps) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="type-label text-fg-muted">{label}</p>
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary-50">
          <Icon className="size-4.5 text-primary-600" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 type-stat text-fg tabular-nums">{value}</p>
      <div className="mt-1 flex min-h-5 items-center justify-between gap-2">
        {hint && <p className="type-caption text-fg-muted">{hint}</p>}
        {to && (
          <ArrowRight
            className="ml-auto size-4 text-fg-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary-600"
            aria-hidden="true"
          />
        )}
      </div>
    </>
  )
  const className = "rounded-xl border border-line bg-surface p-5"
  if (!to) return <div className={className}>{body}</div>
  return (
    <Link
      to={to}
      className={`group block ${className} transition duration-200 outline-none hover:border-primary-300 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-primary-500`}
    >
      {body}
    </Link>
  )
}
