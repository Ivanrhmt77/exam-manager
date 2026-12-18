import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { cn } from "@/lib/utils"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { TOPIC_NAME_MAX } from "@/features/materials/materials"
import { topicsApi, type TopicDetail } from "@/features/topics/api"

export type SplitRequest = { topic: TopicDetail }

type SplitTopicModalProps = {
  request: SplitRequest | null
  onClose: () => void
  onSplit: (name: string) => void
}

export default function SplitTopicModal({ request, onClose, onSplit }: SplitTopicModalProps) {
  const [mergedId, setMergedId] = useState("")
  const [name, setName] = useState("")
  const [nameError, setNameError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const topic = request?.topic

  useEffect(() => {
    if (!request) return
    const first = request.topic.merged[0]
    setMergedId(first?.id ?? "")
    setName(first?.name ?? "")
    setNameError(undefined)
    setError(null)
  }, [request])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!topic || !mergedId) return
    if (!name.trim()) {
      setNameError("Nama topik wajib diisi.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const restored = await topicsApi.split(topic.id, mergedId, name.trim())
      onSplit(restored.name)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={request !== null}
      onClose={() => !saving && onClose()}
      title="Pisahkan topik"
      description={
        topic && (
          <>
            Topik <strong>{topic.name}</strong> adalah gabungan {topic.merged.length + 1} topik. Pilih topik yang dikembalikan
            menjadi topik sendiri beserta materinya.
          </>
        )
      }
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <fieldset className="flex flex-col gap-2" disabled={saving}>
            <legend className="mb-2 type-label-md text-neutral-700">Topik yang dipisahkan</legend>
            {topic?.merged.map((merged) => (
              <label
                key={merged.id}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                  mergedId === merged.id ? "border-primary-500 bg-primary-50" : "border-neutral-200 hover:bg-neutral-50",
                )}
              >
                <input
                  type="radio"
                  name="split-topic"
                  value={merged.id}
                  checked={mergedId === merged.id}
                  onChange={() => {
                    setMergedId(merged.id)
                    setName(merged.name)
                    setNameError(undefined)
                    setError(null)
                  }}
                  className="mt-1 accent-primary-600"
                />
                <span className="min-w-0">
                  <span className="block type-label-lg text-neutral-900">{merged.name}</span>
                  <span className="block type-body-sm text-neutral-500">
                    {merged.material_titles.length > 0 ? merged.material_titles.join(", ") : "Tidak ada di materi mana pun"}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <FormField
            id="split-name"
            label="Nama topik setelah dipisahkan"
            required
            maxLength={TOPIC_NAME_MAX}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setNameError(undefined)
            }}
            error={nameError}
            hint="Ubah bila nama ini sudah dipakai topik lain."
            disabled={saving}
          />
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            Pisahkan
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
