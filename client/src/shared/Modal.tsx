import type { ReactNode } from "react"
import { Dialog } from "@base-ui/react/dialog"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

type ModalProps = {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  size?: "md" | "lg"
  children: ReactNode
}

export default function Modal({ open, onClose, title, description, size = "md", children }: ModalProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-neutral-900/40 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:items-center sm:p-6">
          <Dialog.Popup
            className={cn(
              "relative flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-2xl sm:max-h-[calc(100dvh-3rem)] border border-neutral-200 bg-white shadow-xl transition-all duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
              size === "lg" ? "max-w-2xl" : "max-w-lg",
            )}
          >
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-neutral-200 px-6 py-4">
              <div className="min-w-0">
                <Dialog.Title className="type-title-lg text-neutral-900">{title}</Dialog.Title>
                {description && (
                  <Dialog.Description className="mt-1 type-body-sm text-neutral-500">{description}</Dialog.Description>
                )}
              </div>
              <Dialog.Close
                className="-mr-2 rounded-md p-1.5 text-neutral-400 outline-none hover:bg-neutral-100 hover:text-neutral-700 focus-visible:ring-2 focus-visible:ring-primary-500"
                aria-label="Tutup"
              >
                <X className="size-4" aria-hidden="true" />
              </Dialog.Close>
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [&>form]:flex [&>form]:min-h-0 [&>form]:flex-1 [&>form]:flex-col">
              {children}
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function ModalBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5", className)}>{children}</div>
}

export function ModalFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap justify-end gap-2 rounded-b-2xl border-t border-neutral-200 bg-neutral-50 px-6 py-3">
      {children}
    </div>
  )
}
