import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Page({
  children,
  width = "wide",
  className,
}: {
  children: ReactNode
  width?: "wide" | "narrow"
  className?: string
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full animate-page-in space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8",
        width === "narrow" ? "max-w-3xl" : "max-w-7xl",
        className,
      )}
    >
      {children}
    </div>
  )
}

type SectionProps = {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  flush?: boolean
  className?: string
  children?: ReactNode
}

export function Section({ title, description, actions, flush, className, children }: SectionProps) {
  return (
    <section className={cn("overflow-hidden rounded-xl border border-line bg-surface", className)}>
      {(title || actions) && (
        <div
          className={cn(
            "flex flex-wrap items-start justify-between gap-3 px-5 py-4",
            children !== undefined && "border-b border-line",
          )}
        >
          <div className="min-w-0 space-y-0.5">
            {title && <h2 className="type-section-title text-fg">{title}</h2>}
            {description && <p className="type-caption text-fg-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children !== undefined && <div className={flush ? undefined : "p-5"}>{children}</div>}
    </section>
  )
}

export function FormSection({
  title,
  description,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <fieldset className="space-y-4 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <div className="space-y-0.5">
        <legend className="type-item-title text-fg">{title}</legend>
        {description && <p className="type-caption text-fg-muted">{description}</p>}
      </div>
      {children}
    </fieldset>
  )
}

export type DetailItem = { label: string; value: ReactNode; wide?: boolean }

export function DetailList({ items, columns = 3 }: { items: DetailItem[]; columns?: 2 | 3 | 4 }) {
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-4 sm:grid-cols-2",
        columns === 3 && "lg:grid-cols-3",
        columns === 4 && "lg:grid-cols-4",
      )}
    >
      {items.map((item) => (
        <div key={item.label} className={cn("min-w-0 space-y-1", item.wide && "sm:col-span-full")}>
          <dt className="type-caption text-fg-muted">{item.label}</dt>
          <dd className="type-label break-words text-fg">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
