import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import SelectField from "@/shared/SelectField"
import { generationApi } from "@/features/generation/api"
import {
  MAX_COUNT,
  MIN_COUNT,
  emptyGenerationDraft,
  generationDraftToInput,
  generationSources,
  validateGenerationDraft,
  type Generation,
  type GenerationDraft,
  type GenerationErrors,
} from "@/features/generation/generation"
import { BLOOM_LABELS, DIFFICULTY_LABELS, QUESTION_TYPE_LABELS, toOptions } from "@/features/questions/questions"
import { topicsApi } from "@/features/topics/api"

type GenerateModalProps = {
  open: boolean
  courseId: string
  onClose: () => void
  onCreated: (generation: Generation) => void
}

export default function GenerateModal({ open, courseId, onClose, onCreated }: GenerateModalProps) {
  const sources = useAsync(() => (open ? topicsApi.list(courseId) : Promise.resolve(null)), [courseId, open])
  const [draft, setDraft] = useState<GenerationDraft>(emptyGenerationDraft)
  const [errors, setErrors] = useState<GenerationErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const materials = generationSources(sources.data ?? [])
  const material = materials.find((item) => item.id === draft.material_id)

  const toggleTopic = (id: string) =>
    update({
      topic_ids: draft.topic_ids.includes(id)
        ? draft.topic_ids.filter((topicId) => topicId !== id)
        : [...draft.topic_ids, id],
    })

  useEffect(() => {
    if (!open) return
    setDraft(emptyGenerationDraft())
    setErrors({})
    setError(null)
  }, [open])

  const update = (patch: Partial<GenerationDraft>) => {
    setDraft((current) => ({ ...current, ...patch }))
    setErrors({})
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateGenerationDraft(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSaving(true)
    setError(null)
    try {
      onCreated(await generationApi.create(courseId, generationDraftToInput(draft)))
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title="Buat soal dengan AI"
      description="Soal dibuat dari materi dan topik yang dipilih. Semua hasil perlu Anda review sebelum masuk ke bank soal."
      size="lg"
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          {sources.error ? (
            <Alert variant="error">{getApiErrorMessage(sources.error)}</Alert>
          ) : sources.loading && !sources.data ? (
            <p className="type-body-sm flex items-center gap-2 text-neutral-500">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Memuat materi…
            </p>
          ) : materials.length === 0 ? (
            <Alert variant="info">
              Belum ada materi yang selesai diproses. Unggah materi dan tunggu hingga selesai diproses.
            </Alert>
          ) : (
            <>
              <SelectField
                id="generation-material"
                label="Materi"
                required
                placeholder="Pilih materi"
                options={materials.map((item) => ({ value: item.id, label: item.title }))}
                value={draft.material_id}
                onChange={(event) => update({ material_id: event.target.value, topic_ids: [] })}
                error={errors.material_id}
                disabled={saving}
              />
              {material && (
                <fieldset className="space-y-2">
                  <legend className="type-label-lg text-neutral-900">Topik</legend>
                  <p className="type-body-sm text-neutral-500">
                    Opsional. Bila tidak ada yang dipilih, soal dibuat dari semua topik dalam materi ini.
                  </p>
                  <div className="grid max-h-56 gap-1 overflow-y-auto rounded-md border border-neutral-200 p-2 sm:grid-cols-2">
                    {material.topics.map((topic) => (
                      <label
                        key={topic.id}
                        className="type-body-md flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-neutral-800 hover:bg-neutral-50"
                      >
                        <input
                          type="checkbox"
                          className="accent-primary-600 mt-1 size-4 shrink-0"
                          checked={draft.topic_ids.includes(topic.id)}
                          onChange={() => toggleTopic(topic.id)}
                          disabled={saving}
                        />
                        <span>
                          {topic.name} <span className="text-neutral-500">({topic.chunk_count} chunk)</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="generation-type"
              label="Tipe soal"
              required
              options={toOptions(QUESTION_TYPE_LABELS)}
              value={draft.question_type}
              onChange={(event) =>
                update({
                  question_type: event.target.value as GenerationDraft["question_type"],
                })
              }
              disabled={saving}
            />
            <SelectField
              id="generation-difficulty"
              label="Tingkat kesulitan"
              required
              options={toOptions(DIFFICULTY_LABELS)}
              value={draft.difficulty}
              onChange={(event) =>
                update({
                  difficulty: event.target.value as GenerationDraft["difficulty"],
                })
              }
              disabled={saving}
            />
            <FormField
              id="generation-count"
              label="Jumlah soal"
              required
              type="number"
              min={MIN_COUNT}
              max={MAX_COUNT}
              value={draft.question_count}
              onChange={(event) => update({ question_count: event.target.value })}
              error={errors.question_count}
              hint={`${MIN_COUNT}–${MAX_COUNT} soal; dibuat per 5 soal.`}
              disabled={saving}
            />
            <SelectField
              id="generation-bloom"
              label="Level Bloom"
              placeholder="Mengikuti tingkat kesulitan"
              options={toOptions(BLOOM_LABELS)}
              value={draft.bloom_level}
              onChange={(event) =>
                update({
                  bloom_level: event.target.value as GenerationDraft["bloom_level"],
                })
              }
              disabled={saving}
            />
          </div>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving || materials.length === 0}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            Buat soal
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
