import { Link } from "react-router"
import { ArrowRight, CheckCircle2, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export type AttentionItem = {
  key: string
  icon: LucideIcon
  title: string
  detail?: string
  to?: string
  tone?: "warning" | "danger" | "primary" | "neutral"
}

const TONES = {
  warning: "bg-warning-50 text-warning-700",
  danger: "bg-danger-50 text-danger-700",
  primary: "bg-primary-50 text-primary-700",
  neutral: "bg-surface-hover text-fg-secondary",
}

export default function AttentionList({
  items,
  loading,
  emptyText,
}: {
  items: AttentionItem[]
  loading: boolean
  emptyText: string
}) {
  if (loading)
    return (
      <ul className="divide-y divide-line-subtle" aria-busy="true">
        {[0, 1, 2].map((index) => (
          <li key={index} className="flex h-16 items-center gap-3 px-5">
            <span className="size-9 animate-pulse rounded-lg bg-surface-hover" />
            <span className="h-3.5 w-1/2 animate-pulse rounded bg-surface-hover" />
          </li>
        ))}
      </ul>
    )
  if (items.length === 0)
    return (
      <p className="flex h-16 items-center gap-3 px-5 type-body text-fg-secondary">
        <CheckCircle2 className="size-5 text-success-600" aria-hidden="true" />
        {emptyText}
      </p>
    )
  return (
    <ul className="divide-y divide-line-subtle">
      {items.map((item) => {
        const body = (
          <>
            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", TONES[item.tone ?? "warning"])}>
              <item.icon className="size-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate type-label text-fg">{item.title}</span>
              {item.detail && <span className="block truncate type-caption text-fg-muted">{item.detail}</span>}
            </span>
            {item.to && (
              <ArrowRight
                className="size-4 shrink-0 text-fg-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary-600"
                aria-hidden="true"
              />
            )}
          </>
        )
        return (
          <li key={item.key}>
            {item.to ? (
              <Link
                to={item.to}
                className="group flex min-h-16 items-center gap-3 px-5 py-3 transition-colors outline-none hover:bg-surface-muted focus-visible:bg-surface-muted"
              >
                {body}
              </Link>
            ) : (
              <div className="flex min-h-16 items-center gap-3 px-5 py-3">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
