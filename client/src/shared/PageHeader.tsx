import type { ReactNode } from "react"
import { Link } from "react-router"
import { ChevronRight } from "lucide-react"

export type Crumb = { label: string; to: string }

type PageHeaderProps = {
  title: ReactNode
  description?: ReactNode
  breadcrumbs?: Crumb[]
  meta?: ReactNode
  actions?: ReactNode
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 type-caption text-fg-muted">
        {items.map((item) => (
          <li key={item.to} className="flex min-w-0 items-center gap-1">
            <Link
              to={item.to}
              className="max-w-56 truncate rounded transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
            >
              {item.label}
            </Link>
            <ChevronRight className="size-3.5 shrink-0 text-fg-subtle" aria-hidden="true" />
          </li>
        ))}
      </ol>
    </nav>
  )
}

export default function PageHeader({ title, description, breadcrumbs, meta, actions }: PageHeaderProps) {
  return (
    <header className="space-y-2">
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <h1 className="type-page-title text-balance text-fg">{title}</h1>
          {meta && <div className="flex flex-wrap items-center gap-2">{meta}</div>}
          {description && <p className="max-w-3xl type-body text-fg-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
