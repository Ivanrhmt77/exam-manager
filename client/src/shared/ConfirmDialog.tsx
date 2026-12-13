import { useState, type ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"

type ConfirmDialogProps = {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel: string
  tone?: "danger" | "primary"
  onConfirm: () => Promise<void>
  onClose: () => void
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = "danger",
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    if (pending) return
    setError(null)
    onClose()
  }

  const confirm = async () => {
    setPending(true)
    setError(null)
    try {
      await onConfirm()
      setPending(false)
      onClose()
    } catch (err) {
      setError(getApiErrorMessage(err))
      setPending(false)
    }
  }

  return (
    <Modal open={open} onClose={close} title={title}>
      <ModalBody>
        <div className="type-body-md text-neutral-600">{description}</div>
        {error && <Alert variant="error">{error}</Alert>}
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" onClick={close} disabled={pending}>
          Batal
        </Button>
        <Button
          onClick={confirm}
          disabled={pending}
          className={tone === "danger" ? "bg-danger-600 text-white hover:bg-danger-700" : undefined}
        >
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
