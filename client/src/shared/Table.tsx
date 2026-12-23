import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-xl border border-line bg-surface", className)}>{children}</div>
}

export function PanelToolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">{children}</div>
}

function headerLabel(th: Element) {
  if (th.hasAttribute("data-select")) return ""
  const hidden = Array.from(th.querySelectorAll(".sr-only"))
    .map((node) => node.textContent ?? "")
    .join("")
  const text = (th.textContent ?? "").trim()
  return text === hidden.trim() ? "" : text
}

function labelCells(table: HTMLTableElement) {
  const labels = Array.from(table.querySelectorAll("thead tr:first-child > th")).flatMap((th) =>
    Array<string>((th as HTMLTableCellElement).colSpan || 1).fill(headerLabel(th)),
  )
  const first = labels.findIndex((label) => label !== "")
  for (const row of Array.from(table.tBodies).flatMap((body) => Array.from(body.rows))) {
    let column = 0
    for (const cell of Array.from(row.cells)) {
      const label = column === first ? "" : (labels[column] ?? "")
      if (cell.getAttribute("data-label") !== label) cell.setAttribute("data-label", label)
      column += cell.colSpan || 1
    }
  }
}

export function Table({ children, scroll = false }: { children: ReactNode; scroll?: boolean }) {
  const ref = useRef<HTMLTableElement>(null)
  useLayoutEffect(() => {
    const table = ref.current
    if (!table || scroll) return
    labelCells(table)
    const observer = new MutationObserver(() => labelCells(table))
    observer.observe(table, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [scroll])
  return (
    <table
      ref={ref}
      className={scroll ? "w-full min-w-max text-left whitespace-nowrap" : "data-table w-full text-left"}
    >
      {children}
    </table>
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
