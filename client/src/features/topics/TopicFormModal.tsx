import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { TOPIC_NAME_MAX } from "@/features/materials/materials"
import { topicsApi, type Topic } from "@/features/topics/api"
import { LIMITS } from "@/lib/limits"

type TopicFormModalProps = {
  topic: Topic | null
  onClose: () => void
  onSaved: () => void
}

export default function TopicFormModal({ topic, onClose, onSaved }: TopicFormModalProps) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [nameError, setNameError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!topic) return
    setName(topic.name)
    setDescription(topic.description ?? "")
    setNameError(undefined)
    setError(null)
  }, [topic])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!topic) return
    if (!name.trim()) {
      setNameError("Nama topik wajib diisi.")
      return
    }
    setNameError(undefined)
    setError(null)
    setSaving(true)
    const input = { name: name.trim(), description: description.trim() || null }
    try {
      await topicsApi.update(topic.id, input)
      onSaved()
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={topic !== null} onClose={() => !saving && onClose()} title="Edit topik">
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <FormField
            id="topic-name"
            label="Nama topik"
            required
            maxLength={TOPIC_NAME_MAX}
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={nameError}
            disabled={saving}
          />
          <div className="flex flex-col gap-2">
            <Label htmlFor="topic-description" className="type-label text-fg">
              Deskripsi
            </Label>
            <textarea
              id="topic-description"
              maxLength={LIMITS.description}
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={saving}
              className="w-full rounded-md border border-input px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            />
          </div>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            Simpan perubahan
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
