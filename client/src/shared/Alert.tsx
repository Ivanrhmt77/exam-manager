import type { ReactNode } from "react"
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react"
import { cn } from "@/lib/utils"

const VARIANTS = {
  error: { icon: AlertCircle, className: "border-danger-200 bg-danger-50 text-danger-700" },
  success: { icon: CheckCircle2, className: "border-success-200 bg-success-50 text-success-700" },
  info: { icon: Info, className: "border-info-200 bg-info-50 text-info-700" },
  warning: { icon: TriangleAlert, className: "border-warning-200 bg-warning-50 text-warning-700" },
}

type AlertProps = {
  variant: keyof typeof VARIANTS
  children: ReactNode
}

export default function Alert({ variant, children }: AlertProps) {
  const { icon: Icon, className } = VARIANTS[variant]
  return (
    <div
      className={cn("flex items-start gap-2 rounded-lg border p-3 type-caption", className)}
      role={variant === "error" ? "alert" : "status"}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}
