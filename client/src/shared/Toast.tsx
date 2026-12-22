import { createContext, useCallback, useContext, useState, type ReactNode } from "react"
import { AlertCircle, CheckCircle2, X } from "lucide-react"
import { cn } from "@/lib/utils"

type ToastTone = "success" | "error"

type ToastItem = { id: number; message: string; tone: ToastTone }

type ToastContextValue = (message: string, tone?: ToastTone) => void

const ToastContext = createContext<ToastContextValue | null>(null)

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const show = useCallback<ToastContextValue>(
    (message, tone = "success") => {
      const id = nextId++
      setItems((current) => [...current, { id, message, tone }])
      window.setTimeout(() => dismiss(id), 4000)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        className="pointer-events-none fixed right-4 bottom-4 z-60 flex w-full max-w-sm flex-col gap-2"
        aria-live="polite"
      >
        {items.map((item) => {
          const Icon = item.tone === "success" ? CheckCircle2 : AlertCircle
          return (
            <div
              key={item.id}
              role="status"
              className="pointer-events-auto flex animate-rise-in items-start gap-3 rounded-xl border border-line bg-surface p-3 shadow-lg"
            >
              <Icon
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  item.tone === "success" ? "text-success-600" : "text-danger-600",
                )}
                aria-hidden="true"
              />
              <p className="flex-1 type-body text-fg">{item.message}</p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="rounded p-0.5 text-fg-subtle hover:text-fg-secondary"
                aria-label="Tutup notifikasi"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error("useToast must be used within ToastProvider")
  return context
}
