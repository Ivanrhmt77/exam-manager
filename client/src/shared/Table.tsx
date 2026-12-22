import type { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-xl border border-line bg-surface", className)}>{children}</div>
}

export function PanelToolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">{children}</div>
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max text-left">{children}</table>
    </div>
  )
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn("border-b border-line bg-surface-muted px-4 py-3 type-label-sm text-fg-muted", className)}
      {...props}
    />
  )
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return (
    <td className={cn("border-b border-line-subtle px-4 py-3 type-body text-fg-secondary", className)} {...props} />
  )
}

export function Tr({ className, selected, ...props }: ComponentProps<"tr"> & { selected?: boolean }) {
  return (
    <tr
      aria-selected={selected}
      className={cn(
        "transition-colors duration-150",
        selected ? "bg-primary-50/60" : "hover:bg-surface-muted",
        className,
      )}
      {...props}
    />
  )
}
