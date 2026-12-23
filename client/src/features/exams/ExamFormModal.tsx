import { useEffect, useState, type FormEvent } from "react"
import { Loader2, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import { FormSection } from "@/shared/Layout"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import SelectField from "@/shared/SelectField"
import { ClassStatusBadge } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { formatPeriod, formatSchedule, toOptions, type ClassItem } from "@/shared/academic"
import { lecturerApi } from "@/features/lecturer/api"
import AnswerKeyOption from "@/features/exams/AnswerKeyOption"
import { examsApi } from "@/features/exams/api"
import {
  EXAM_TYPE_LABELS,
  NATURE_LABELS,
  examClassGroups,
  formFromExam,
  formToInput,
  periodKey,
  validateExamForm,
  type Exam,
  type ExamFormErrors,
  type ExamFormValues,
} from "@/features/exams/exams"
import { TextArea } from "@/features/questions/QuestionFields"
import { questionSetsApi } from "@/features/question-sets/api"
import type { QuestionSet } from "@/features/question-sets/questionSets"
import { LIMITS } from "@/lib/limits"

type ExamFormModalProps = {
  open: boolean
  courseId: string
  exam: Exam | null
  questionSet?: QuestionSet | null
  onClose: () => void
  onSaved: (exam: Exam) => void
}

const EMPTY: ExamFormValues = {
  title: "",
  exam_type: "uts",
  period: "",
  nature: "closed",
  date: "",
  start_time: "",
  end_time: "",
  duration_minutes: "90",
  instructions: "",
  show_answer_key: false,
  class_ids: [],
}

export default function ExamFormModal({
  open,
  courseId,
  exam,
  questionSet = null,
  onClose,
  onSaved,
}: ExamFormModalProps) {
  const [values, setValues] = useState<ExamFormValues>(EMPTY)
  const [setId, setSetId] = useState("")
  const [setIdError, setSetIdError] = useState<string | undefined>()
  const [errors, setErrors] = useState<ExamFormErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const {
    data,
    error: loadError,
    loading,
    reload,
  } = useAsync(() => (open ? lecturerApi.classes() : Promise.resolve(null)), [open])
  const choosingSet = !exam && !questionSet
  const { data: sets } = useAsync(
    () => (open && choosingSet ? questionSetsApi.list(courseId) : Promise.resolve(null)),
    [open, choosingSet, courseId],
  )
  const setOptions = (sets ?? [])
    .filter((item) => item.question_count > 0)
    .map((item) => ({ value: item.id, label: `${item.title} (${item.question_count} soal)` }))

  useEffect(() => {
    if (!open) return
    setValues(exam ? formFromExam(exam) : { ...EMPTY, title: questionSet?.title ?? "" })
    setSetId(questionSet?.id ?? "")
    setSetIdError(undefined)
    setErrors({})
    setError(null)
  }, [open, exam, questionSet])

  const groups = examClassGroups(data ?? [], courseId, exam?.classes.map((cls) => cls.id) ?? [])
  const toggleClass = (cls: ClassItem) => {
    const checked = values.class_ids.includes(cls.id)
    update({
      period: periodKey(cls.academic_year, cls.term),
      class_ids: checked ? values.class_ids.filter((id) => id !== cls.id) : [...values.class_ids, cls.id],
    })
  }

  const update = (patch: Partial<ExamFormValues>) => {
    setValues((value) => ({ ...value, ...patch }))
    setErrors({})
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateExamForm(values)
    setErrors(found)
    const missingSet = !exam && !setId
    setSetIdError(missingSet ? "Pilih paket soal." : undefined)
    if (Object.keys(found).length > 0 || missingSet) return
    setSaving(true)
    setError(null)
    try {
      const input = formToInput(values)
      onSaved(
        exam
          ? await examsApi.update(exam.id, input)
          : await examsApi.create(courseId, { ...input, question_set_id: setId }),
      )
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
      title={exam ? "Edit informasi ujian" : "Buat ujian"}
      size="lg"
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          {(questionSet || choosingSet) && (
            <FormSection title="Soal" description="Soal paket disalin ke ujian ini.">
              {questionSet && (
                <p className="type-body text-fg-secondary">
                  Paket soal: <span className="type-label text-fg">{questionSet.title}</span> (
                  {questionSet.items.length} soal)
                </p>
              )}
              {choosingSet && (
                <SelectField
                  id="exam-question-set"
                  label="Paket soal"
                  required
                  placeholder={
                    sets ? (setOptions.length ? "Pilih paket soal" : "Belum ada paket soal berisi soal") : "Memuat…"
                  }
                  options={setOptions}
                  value={setId}
                  onChange={(event) => {
                    setSetId(event.target.value)
                    setSetIdError(undefined)
                  }}
                  error={setIdError}
                  disabled={saving}
                />
              )}
            </FormSection>
          )}
          <FormSection title="Informasi ujian">
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField
                id="exam-type"
                label="Jenis ujian"
                required
                options={toOptions(EXAM_TYPE_LABELS)}
                value={values.exam_type}
                onChange={(event) => update({ exam_type: event.target.value as ExamFormValues["exam_type"] })}
                disabled={saving}
              />
              <div className="sm:col-span-2">
                <FormField
                  id="exam-title"
                  label="Judul"
                  required
                  maxLength={255}
                  value={values.title}
                  onChange={(event) => update({ title: event.target.value })}
                  error={errors.title}
                  hint={values.exam_type === "other" ? "Dipakai sebagai nama ujian di kop naskah." : undefined}
                  placeholder={values.exam_type === "other" ? "Contoh: Ujian Praktikum" : "Contoh: UTS Basis Data"}
                  disabled={saving}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField
                id="exam-nature"
                label="Sifat"
                required
                options={toOptions(NATURE_LABELS)}
                value={values.nature}
                onChange={(event) => update({ nature: event.target.value as ExamFormValues["nature"] })}
                disabled={saving}
              />
            </div>
            <TextArea
              id="exam-instructions"
              maxLength={LIMITS.instructions}
              label="Catatan"
              value={values.instructions}
              onChange={(value) => update({ instructions: value })}
              hint="Opsional. Dicetak di naskah di bawah tabel informasi."
              disabled={saving}
            />
          </FormSection>
          <FormSection title="Kelas peserta" description="Mahasiswa di kelas terpilih menjadi peserta ujian.">
            <div className="space-y-2">
              <div className={`rounded-lg border ${errors.class_ids ? "border-danger-500" : "border-line"}`}>
                {loading && !data ? (
                  <LoadingRows rows={2} />
                ) : loadError ? (
                  <ErrorState error={loadError} onRetry={reload} />
                ) : groups.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="Tidak ada kelas aktif"
                    description="Anda belum memiliki kelas mata kuliah ini pada periode berjalan. Kelas dibuat oleh admin."
                  />
                ) : (
                  groups.map((group) => {
                    const otherPeriod = values.class_ids.length > 0 && group.key !== values.period
                    return (
                      <div key={group.key} className="border-b border-line-subtle last:border-b-0">
                        <p className="bg-surface-muted px-4 py-2 type-label-sm text-fg-secondary">
                          {formatPeriod(group.academic_year, group.term)}
                        </p>
                        <ul className="divide-y divide-line-subtle">
                          {group.classes.map((cls) => (
                            <li key={cls.id}>
                              <label
                                className={`flex items-center gap-3 px-4 py-3 ${otherPeriod ? "opacity-60" : "cursor-pointer hover:bg-surface-muted"}`}
                              >
                                <input
                                  type="checkbox"
                                  className="size-4 accent-primary-600"
                                  checked={values.class_ids.includes(cls.id)}
                                  onChange={() => toggleClass(cls)}
                                  disabled={saving || otherPeriod}
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block type-label text-fg">{cls.name}</span>
                                  <span className="block type-caption text-fg-muted">
                                    {formatSchedule(cls)} · {cls.student_count} mahasiswa
                                  </span>
                                </span>
                                <ClassStatusBadge status={cls.status} />
                              </label>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })
                )}
              </div>
              <p className={`type-caption ${errors.class_ids ? "text-danger-600" : "text-fg-muted"}`}>
                {errors.class_ids ?? "Hanya kelas aktif pada periode berjalan."}
              </p>
            </div>
          </FormSection>
          <FormSection
            title="Jadwal"
            description="Waktu dalam WIB. Boleh dikosongkan dahulu; bila diisi, tanggal dan jam dicetak di naskah."
          >
            <div className="grid gap-4 sm:grid-cols-4">
              <FormField
                id="exam-date"
                label="Tanggal"
                type="date"
                value={values.date}
                onChange={(event) => update({ date: event.target.value })}
                error={errors.date}
                disabled={saving}
              />
              <FormField
                id="exam-start"
                label="Jam mulai"
                type="time"
                value={values.start_time}
                onChange={(event) => update({ start_time: event.target.value })}
                error={errors.start_time}
                disabled={saving}
              />
              <FormField
                id="exam-end"
                label="Jam selesai"
                type="time"
                value={values.end_time}
                onChange={(event) => update({ end_time: event.target.value })}
                error={errors.end_time}
                disabled={saving}
              />
              <FormField
                id="exam-duration"
                label="Durasi (menit)"
                type="number"
                min={1}
                max={600}
                required
                value={values.duration_minutes}
                onChange={(event) => update({ duration_minutes: event.target.value })}
                error={errors.duration_minutes}
                disabled={saving}
              />
            </div>
          </FormSection>
          <FormSection title="Setelah ujian">
            <AnswerKeyOption
              id="exam-answer-key"
              checked={values.show_answer_key}
              disabled={saving}
              onChange={(checked) => update({ show_answer_key: checked })}
            />
          </FormSection>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {exam ? "Simpan perubahan" : "Buat ujian"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
