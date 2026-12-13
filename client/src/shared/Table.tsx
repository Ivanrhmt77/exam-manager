import type { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-xl border border-neutral-200 bg-white", className)}>{children}</div>
}

export function PanelToolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 px-4 py-3">{children}</div>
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
      className={cn("border-b border-neutral-200 bg-neutral-50 px-4 py-3 type-label-md text-neutral-500", className)}
      {...props}
    />
  )
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-b border-neutral-100 px-4 py-3 type-body-md text-neutral-700", className)} {...props} />
}

export function Tr({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("transition-colors hover:bg-neutral-50", className)} {...props} />
}
