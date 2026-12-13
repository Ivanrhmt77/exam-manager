import type { ReactNode } from "react"
import { AlertTriangle, Inbox, RotateCw, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-neutral-100" role="status" aria-label="Memuat data">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-4">
          <div className="h-3 w-1/4 animate-pulse rounded bg-neutral-200" />
          <div className="h-3 w-1/3 animate-pulse rounded bg-neutral-100" />
          <div className="ml-auto h-3 w-16 animate-pulse rounded bg-neutral-100" />
        </div>
      ))}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center" role="alert">
      <span className="flex size-11 items-center justify-center rounded-full bg-danger-50">
        <AlertTriangle className="size-5 text-danger-600" aria-hidden="true" />
      </span>
      <p className="mt-3 type-title-md text-neutral-900">Gagal memuat data</p>
      <p className="mt-1 max-w-md type-body-md text-neutral-500">{getApiErrorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" className="mt-4" onClick={onRetry}>
          <RotateCw aria-hidden="true" />
          Coba lagi
        </Button>
      )}
    </div>
  )
}

type EmptyStateProps = {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-neutral-100">
        <Icon className="size-5 text-neutral-500" aria-hidden="true" />
      </span>
      <p className="mt-3 type-title-md text-neutral-900">{title}</p>
      {description && <p className="mt-1 max-w-md type-body-md text-neutral-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
