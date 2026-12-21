import { AlertCircle, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import FormField from "@/shared/FormField"
import {
  MAX_ACCEPTED_ANSWERS,
  MAX_KEYWORDS,
  MAX_OPTIONS,
  MIN_OPTIONS,
  SHORT_ANSWER_MAX,
  optionLetter,
  removeOption,
  type DraftErrors,
  type QuestionDraft,
} from "@/features/questions/questions"

export function TextArea({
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

export function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="flex items-center gap-1.5 type-body-sm text-danger-600">
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      {message}
    </p>
  )
}

type QuestionContentFieldsProps = {
  draft: QuestionDraft
  errors: DraftErrors
  disabled: boolean
  onChange: (draft: QuestionDraft) => void
}

export function QuestionContentFields({
  draft,
  errors,
  disabled,
  onChange,
}: QuestionContentFieldsProps) {
  const update = (patch: Partial<QuestionDraft>) => onChange({ ...draft, ...patch })
  const setOption = (index: number, value: string) =>
    update({ options: draft.options.map((option, i) => (i === index ? value : option)) })
  const type = draft.question_type

  return (
    <>
          <TextArea
            id="question-text"
            label={type === "true_false" ? "Pernyataan" : "Teks soal"}
            required
            rows={4}
            value={draft.question_text}
            onChange={(value) => update({ question_text: value })}
            error={errors.question_text}
            hint="Rumus: pangkat dengan ^ (10^2, x^{n+1}), indeks bawah dengan _ (v_0, v_{maks})."
            disabled={disabled}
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
                    disabled={disabled}
                    aria-label={`Pilihan ${optionLetter(index)} benar`}
                  />
                  <span className="w-5 shrink-0 type-label-lg text-neutral-500">{optionLetter(index)}</span>
                  <Input
                    value={option}
                    onChange={(event) => setOption(index, event.target.value)}
                    disabled={disabled}
                    aria-label={`Pilihan ${optionLetter(index)}`}
                    aria-invalid={Boolean(errors.options) && !option.trim()}
                    className="h-10 text-sm"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onChange(removeOption(draft, index))}
                    disabled={disabled || draft.options.length <= MIN_OPTIONS}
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
                  disabled={disabled || draft.options.length >= MAX_OPTIONS}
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
                      disabled={disabled}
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
              disabled={disabled}
            />
          )}
          {type === "short_answer" && (
            <TextArea
              id="question-accepted-answers"
              label="Jawaban alternatif"
              value={draft.accepted_answers}
              onChange={(value) => update({ accepted_answers: value })}
              error={errors.accepted_answers}
              hint={`Satu jawaban per baris, maksimal ${MAX_ACCEPTED_ANSWERS}, misalnya kepanjangan singkatan atau sinonim. Huruf besar/kecil diabaikan. Salah ketik ditoleransi 1 per 4 huruf (maks. 3), masing-masing mengurangi nilai 25%; angka dan jawaban sampai 4 huruf harus persis.`}
              disabled={disabled}
            />
          )}
          {type === "essay" && (
            <>
              <TextArea
                id="question-model-answer"
                label="Jawaban model"
                value={draft.answer_key}
                onChange={(value) => update({ answer_key: value })}
                disabled={disabled}
              />
              <TextArea
                id="question-rubric"
                label="Rubrik penilaian"
                value={draft.rubric}
                onChange={(value) => update({ rubric: value })}
                hint="Poin yang dinilai beserta bobotnya."
                disabled={disabled}
              />
              <TextArea
                id="question-keywords"
                label="Kata kunci"
                value={draft.keywords}
                onChange={(value) => update({ keywords: value })}
                error={errors.keywords}
                hint={`Satu kata kunci per baris, maksimal ${MAX_KEYWORDS}; sinonim dipisahkan koma, misalnya "primary key, kunci primer, PK". Dipakai penilaian AI: jawaban tanpa satu pun kata kunci bernilai 0.`}
                disabled={disabled}
              />
            </>
          )}
          <TextArea
            id="question-explanation"
            label="Pembahasan"
            value={draft.explanation}
            onChange={(value) => update({ explanation: value })}
            disabled={disabled}
          />
    </>
  )
}
