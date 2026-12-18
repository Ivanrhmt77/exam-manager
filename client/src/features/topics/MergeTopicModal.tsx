import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { cn } from "@/lib/utils"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import ComboboxField from "@/shared/ComboboxField"
import { TOPIC_NAME_MAX } from "@/features/materials/materials"
import { topicsApi, type TopicDetail } from "@/features/topics/api"
import { mergedName, type MergeNameChoice } from "@/features/topics/topics"

type MergeTopicModalProps = {
  source: TopicDetail | null
  topics: TopicDetail[]
  onClose: () => void
  onMerged: (name: string) => void
}

export default function MergeTopicModal({ source, topics, onClose, onMerged }: MergeTopicModalProps) {
  const [targetId, setTargetId] = useState("")
  const [choice, setChoice] = useState<MergeNameChoice>("target")
  const [newName, setNewName] = useState("")
  const [targetError, setTargetError] = useState<string | undefined>()
  const [nameError, setNameError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const options = topics.filter((topic) => topic.id !== source?.id)
  const target = options.find((topic) => topic.id === targetId)
  const targetOptions = useMemo(
    () => topics.filter((topic) => topic.id !== source?.id).map((topic) => ({ value: topic.id, label: topic.name, description: `${topic.material_count} materi` })),
    [topics, source],
  )

  useEffect(() => {
    if (!source) return
    setTargetId("")
    setChoice("target")
    setNewName("")
    setTargetError(undefined)
    setNameError(undefined)
    setError(null)
  }, [source])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!source) return
    if (!target) {
      setTargetError("Pilih topik tujuan.")
      return
    }
    const name = mergedName(choice, source.name, target.name, newName)
    if (name === "") {
      setNameError("Nama topik wajib diisi.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      await topicsApi.merge(source.id, target.id, name === target.name ? null : name)
      onMerged(name)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const nameOptions: { value: MergeNameChoice; label: string }[] = [
    { value: "target", label: target ? target.name : "Nama topik tujuan" },
    { value: "source", label: source?.name ?? "" },
    { value: "new", label: "Nama baru" },
  ]

  return (
    <Modal
      open={source !== null}
      onClose={() => !saving && onClose()}
      title="Gabungkan topik"
      description={
        source && (
          <>
            Topik <strong>{source.name}</strong> ({source.material_count} materi) disatukan dengan topik tujuan. Materi dan
            chunk-nya ikut menjadi bagian topik hasil gabungan. Topik asal tetap tercatat dan dapat dipisahkan kembali.
          </>
        )
      }
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <ComboboxField
            id="merge-target"
            label="Gabungkan dengan"
            required
            placeholder="Cari topik"
            emptyText="Topik tidak ditemukan."
            options={targetOptions}
            value={targetId}
            onValueChange={(value) => {
              setTargetId(value)
              setTargetError(undefined)
            }}
            error={targetError}
            disabled={saving}
          />
          <fieldset className="flex flex-col gap-2" disabled={saving}>
            <legend className="mb-2 type-label-md text-neutral-700">Nama topik hasil gabungan</legend>
            {nameOptions.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                  choice === option.value ? "border-primary-500 bg-primary-50" : "border-neutral-200 hover:bg-neutral-50",
                )}
              >
                <input
                  type="radio"
                  name="merge-name"
                  value={option.value}
                  checked={choice === option.value}
                  onChange={() => {
                    setChoice(option.value)
                    setNameError(undefined)
                  }}
                  className="accent-primary-600"
                />
                <span className="type-body-md text-neutral-900">{option.label}</span>
              </label>
            ))}
            {choice === "new" && (
              <FormField
                id="merge-new-name"
                label="Nama baru"
                required
                maxLength={TOPIC_NAME_MAX}
                value={newName}
                onChange={(event) => {
                  setNewName(event.target.value)
                  setNameError(undefined)
                }}
                error={nameError}
              />
            )}
          </fieldset>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            Gabungkan
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
