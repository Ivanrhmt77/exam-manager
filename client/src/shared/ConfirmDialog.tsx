import { useState, type ReactNode } from "react"
import { Loader2, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"

export const CONFIRM_PHRASE = "HAPUS"

type ConfirmDialogProps = {
  open: boolean
  title: string
  description: ReactNode
  consequences?: string[]
  requirePhrase?: boolean
  confirmLabel: string
  tone?: "danger" | "primary"
  onConfirm: () => Promise<void>
  onClose: () => void
}

export function DangerNotice({ consequences }: { consequences: string[] }) {
  return (
    <div className="rounded-lg border border-danger-200 bg-danger-50 p-3">
      <p className="flex items-center gap-2 type-label text-danger-800">
        <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
        Tindakan ini tidak dapat dibatalkan
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-9 type-caption text-danger-800">
        {consequences.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

export function PhraseInput({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <div className="space-y-2">
      <label htmlFor="confirm-phrase" className="block type-label text-fg-secondary">
        Ketik <span className="font-mono font-semibold text-fg">{CONFIRM_PHRASE}</span> untuk melanjutkan
      </label>
      <Input
        id="confirm-phrase"
        maxLength={20}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        disabled={disabled}
        className="h-10 font-mono"
      />
    </div>
  )
}

export default function ConfirmDialog({
  open,
  title,
  description,
  consequences,
  requirePhrase = false,
  confirmLabel,
  tone = "danger",
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phrase, setPhrase] = useState("")
  const blocked = requirePhrase && phrase.trim().toUpperCase() !== CONFIRM_PHRASE

  const close = () => {
    if (pending) return
    setError(null)
    setPhrase("")
    onClose()
  }

  const confirm = async () => {
    setPending(true)
    setError(null)
    try {
      await onConfirm()
      setPending(false)
      setPhrase("")
      onClose()
    } catch (err) {
      setError(getApiErrorMessage(err))
      setPending(false)
    }
  }

  return (
    <Modal open={open} onClose={close} title={title}>
      <ModalBody>
        <div className="type-body text-fg-secondary">{description}</div>
        {consequences && consequences.length > 0 && <DangerNotice consequences={consequences} />}
        {requirePhrase && <PhraseInput value={phrase} onChange={setPhrase} disabled={pending} />}
        {error && <Alert variant="error">{error}</Alert>}
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" onClick={close} disabled={pending}>
          Batal
        </Button>
        <Button
          onClick={confirm}
          disabled={pending || blocked}
          className={tone === "danger" ? "bg-danger-600 text-white hover:bg-danger-700" : undefined}
        >
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {confirmLabel}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
