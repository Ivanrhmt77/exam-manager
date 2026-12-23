import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

const TONES = {
  neutral: "bg-surface-hover text-fg-secondary",
  primary: "bg-primary-50 text-primary-700",
  success: "bg-success-50 text-success-700",
  warning: "bg-warning-50 text-warning-700",
  danger: "bg-danger-50 text-danger-700",
  violet: "bg-violet-50 text-violet-700",
}

export default function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: keyof typeof TONES
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 type-label-sm whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
