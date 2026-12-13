import type { LucideIcon } from "lucide-react"

type StatCardProps = {
  icon: LucideIcon
  label: string
  value: number | string
  hint?: string
}

export default function StatCard({ icon: Icon, label, value, hint }: StatCardProps) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="type-label-lg text-neutral-500">{label}</p>
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary-50">
          <Icon className="size-4.5 text-primary-600" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 type-display-md text-neutral-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 type-body-sm text-neutral-500">{hint}</p>}
    </div>
  )
}
