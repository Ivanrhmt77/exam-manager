import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { FormSection } from "@/shared/Layout"
import SelectField from "@/shared/SelectField"
import { materialsApi } from "@/features/materials/api"
import { questionsApi } from "@/features/questions/api"
import { QuestionContentFields } from "@/features/questions/QuestionFields"
import {
  BLOOM_LABELS,
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  changeType,
  draftFromQuestion,
  draftToInput,
  emptyDraft,
  materialLabel,
  toOptions,
  topicLabel,
  validateDraft,
  type DraftErrors,
  type Question,
  type QuestionDraft,
  type QuestionType,
} from "@/features/questions/questions"
import { topicsApi } from "@/features/topics/api"

export function useQuestionSources(courseId: string) {
  const { data } = useAsync(() => Promise.all([topicsApi.list(courseId), materialsApi.list(courseId)]), [courseId])
  const [topics, materials] = data ?? [[], []]
  return {
    topics: topics.map((topic) => ({ value: topic.id, label: topic.name })),
    materials: materials.map((material) => ({ value: material.id, label: material.title })),
  }
}

type Choice = { value: string; label: string }

type QuestionFormModalProps = {
  open: boolean
  courseId: string
  question: Question | null
  topics: Choice[]
  materials: Choice[]
  onClose: () => void
  onSaved: (question: Question) => void
}

function PreviousSource({ label }: { label: { name: string; note: string | null } | null }) {
  if (!label?.note || label.note === "tidak ada di materi") return null
  return (
    <p className="type-caption text-fg-muted">
      Sebelumnya: {label.name} ({label.note}). Pilih yang baru untuk menggantinya.
    </p>
  )
}

export default function QuestionFormModal({
  open,
  courseId,
  question,
  topics,
  materials,
  onClose,
  onSaved,
}: QuestionFormModalProps) {
  const [draft, setDraft] = useState<QuestionDraft>(emptyDraft)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setDraft(question ? draftFromQuestion(question) : emptyDraft())
    setErrors({})
    setError(null)
  }, [open, question])

  const update = (patch: Partial<QuestionDraft>) => {
    setDraft((current) => ({ ...current, ...patch }))
    setErrors({})
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateDraft(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSaving(true)
    setError(null)
    try {
      const input = draftToInput(draft)
      const saved = question
        ? await questionsApi.update(question.id, input)
        : await questionsApi.create(courseId, input)
      onSaved(saved)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const type = draft.question_type

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title={question ? "Edit soal" : "Tambah soal"} size="lg">
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <FormSection title="Pengaturan">
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField
                id="question-type"
                label="Tipe soal"
                required
                options={toOptions(QUESTION_TYPE_LABELS)}
                value={type}
                onChange={(event) => {
                  setDraft(changeType(draft, event.target.value as QuestionType))
                  setErrors({})
                }}
                disabled={saving}
              />
              <SelectField
                id="question-difficulty"
                label="Tingkat kesulitan"
                required
                options={toOptions(DIFFICULTY_LABELS)}
                value={draft.difficulty}
                onChange={(event) => update({ difficulty: event.target.value as QuestionDraft["difficulty"] })}
                disabled={saving}
              />
              <SelectField
                id="question-bloom"
                label="Level Bloom"
                placeholder="Tidak ditentukan"
                options={toOptions(BLOOM_LABELS)}
                value={draft.bloom_level}
                onChange={(event) => update({ bloom_level: event.target.value as QuestionDraft["bloom_level"] })}
                disabled={saving}
              />
            </div>
          </FormSection>
          <QuestionContentFields
            draft={draft}
            errors={errors}
            disabled={saving}
            onChange={(next) => {
              setDraft(next)
              setErrors({})
            }}
          />
          <FormSection title="Asal soal" description="Opsional. Membantu menyaring soal di bank soal.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <SelectField
                  id="question-topic"
                  label="Topik"
                  placeholder="Tanpa topik"
                  options={topics}
                  value={draft.topic_id}
                  onChange={(event) => update({ topic_id: event.target.value })}
                  disabled={saving}
                />
                {question && !draft.topic_id && <PreviousSource label={topicLabel(question)} />}
              </div>
              <div className="flex flex-col gap-2">
                <SelectField
                  id="question-material"
                  label="Materi acuan"
                  placeholder="Tanpa materi"
                  options={materials}
                  value={draft.material_id}
                  onChange={(event) => update({ material_id: event.target.value })}
                  disabled={saving}
                />
                {question && !draft.material_id && <PreviousSource label={materialLabel(question)} />}
              </div>
            </div>
          </FormSection>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {question ? "Simpan perubahan" : "Simpan soal"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
