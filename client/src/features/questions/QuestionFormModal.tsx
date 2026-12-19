import { useEffect, useState, type FormEvent } from "react"
import { AlertCircle, Loader2, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import SelectField from "@/shared/SelectField"
import { materialsApi } from "@/features/materials/api"
import { questionsApi } from "@/features/questions/api"
import {
  BLOOM_LABELS,
  DIFFICULTY_LABELS,
  MAX_OPTIONS,
  MIN_OPTIONS,
  QUESTION_TYPE_LABELS,
  SHORT_ANSWER_MAX,
  changeType,
  draftFromQuestion,
  draftToInput,
  emptyDraft,
  materialLabel,
  optionLetter,
  removeOption,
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

function TextArea({
  id,
  label,
  value,
  onChange,
  rows = 3,
  required,
  error,
  hint,
  disabled,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  rows?: number
  required?: boolean
  error?: string
  hint?: string
  disabled?: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="type-label-md text-neutral-700">
        {label}
        {required && <span className="text-danger-600" aria-hidden="true">*</span>}
      </Label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className="w-full rounded-md border border-input px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive"
      />
      {error ? (
        <FieldError id={`${id}-error`} message={error} />
      ) : (
        hint && (
          <p id={`${id}-hint`} className="type-body-sm text-neutral-500">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="flex items-center gap-1.5 type-body-sm text-danger-600">
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      {message}
    </p>
  )
}

function PreviousSource({ label }: { label: { name: string; note: string | null } | null }) {
  if (!label?.note || label.note === "tidak ada di materi") return null
  return (
    <p className="type-body-sm text-neutral-500">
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

  const setOption = (index: number, value: string) =>
    update({ options: draft.options.map((option, i) => (i === index ? value : option)) })

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateDraft(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSaving(true)
    setError(null)
    try {
      const input = draftToInput(draft)
      const saved = question ? await questionsApi.update(question.id, input) : await questionsApi.create(courseId, input)
      onSaved(saved)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const type = draft.question_type

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title={question ? "Ubah soal" : "Tambah soal"} size="lg">
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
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
          <TextArea
            id="question-text"
            label={type === "true_false" ? "Pernyataan" : "Teks soal"}
            required
            rows={4}
            value={draft.question_text}
            onChange={(value) => update({ question_text: value })}
            error={errors.question_text}
            disabled={saving}
          />
          {type === "multiple_choice" && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 type-label-md text-neutral-700">
                Pilihan jawaban<span className="text-danger-600" aria-hidden="true">*</span>
                <span className="ml-1 type-body-sm text-neutral-500">(pilih satu jawaban benar)</span>
              </legend>
              {draft.options.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="question-correct"
                    className="size-4 shrink-0 accent-primary-600"
                    checked={draft.correct === index}
                    onChange={() => update({ correct: index })}
                    disabled={saving}
                    aria-label={`Pilihan ${optionLetter(index)} benar`}
                  />
                  <span className="w-5 shrink-0 type-label-lg text-neutral-500">{optionLetter(index)}</span>
                  <Input
                    value={option}
                    onChange={(event) => setOption(index, event.target.value)}
                    disabled={saving}
                    aria-label={`Pilihan ${optionLetter(index)}`}
                    aria-invalid={Boolean(errors.options) && !option.trim()}
                    className="h-10 text-sm"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDraft(removeOption(draft, index))}
                    disabled={saving || draft.options.length <= MIN_OPTIONS}
                    aria-label={`Hapus pilihan ${optionLetter(index)}`}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
              ))}
              {errors.options && <FieldError id="question-options-error" message={errors.options} />}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => update({ options: [...draft.options, ""] })}
                  disabled={saving || draft.options.length >= MAX_OPTIONS}
                >
                  <Plus aria-hidden="true" />
                  Tambah pilihan
                </Button>
              </div>
            </fieldset>
          )}
          {type === "true_false" && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 type-label-md text-neutral-700">
                Kunci jawaban<span className="text-danger-600" aria-hidden="true">*</span>
              </legend>
              <div className="flex gap-6">
                {[
                  { value: "true", label: "Benar" },
                  { value: "false", label: "Salah" },
                ].map((choice) => (
                  <label key={choice.value} className="flex cursor-pointer items-center gap-2 type-body-md text-neutral-700">
                    <input
                      type="radio"
                      name="question-true-false"
                      className="size-4 accent-primary-600"
                      checked={draft.answer_key === choice.value}
                      onChange={() => update({ answer_key: choice.value })}
                      disabled={saving}
                    />
                    {choice.label}
                  </label>
                ))}
              </div>
              {errors.answer_key && <FieldError id="question-answer-error" message={errors.answer_key} />}
            </fieldset>
          )}
          {type === "short_answer" && (
            <FormField
              id="question-answer"
              label="Kunci jawaban"
              required
              maxLength={SHORT_ANSWER_MAX}
              value={draft.answer_key}
              onChange={(event) => update({ answer_key: event.target.value })}
              error={errors.answer_key}
              hint="Berupa kata, frasa, angka, atau simbol."
              disabled={saving}
            />
          )}
          {type === "essay" && (
            <>
              <TextArea
                id="question-model-answer"
                label="Jawaban model"
                value={draft.answer_key}
                onChange={(value) => update({ answer_key: value })}
                disabled={saving}
              />
              <TextArea
                id="question-rubric"
                label="Rubrik penilaian"
                value={draft.rubric}
                onChange={(value) => update({ rubric: value })}
                hint="Poin yang dinilai beserta bobotnya."
                disabled={saving}
              />
            </>
          )}
          <TextArea
            id="question-explanation"
            label="Pembahasan"
            value={draft.explanation}
            onChange={(value) => update({ explanation: value })}
            disabled={saving}
          />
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
