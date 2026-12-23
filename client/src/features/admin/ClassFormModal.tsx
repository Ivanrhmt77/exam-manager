import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import ComboboxField from "@/shared/ComboboxField"
import SelectField from "@/shared/SelectField"
import {
  DAYS,
  TERM_LABELS,
  classLetter,
  fetchCurrentPeriod,
  formatAcademicYear,
  nextClassIndex,
  toOptions,
  type ClassItem,
  type Course,
  type Term,
} from "@/shared/academic"
import { adminApi } from "@/features/admin/api"
import { validateClassForm, type ClassFormValues } from "@/features/admin/validation"
import { LIMITS } from "@/lib/limits"

type ClassFormModalProps = {
  open: boolean
  classItem: ClassItem | null
  courses: Course[]
  classes?: ClassItem[]
  onClose: () => void
  onSaved: (item: ClassItem, created: boolean) => void
}

const CURRENT_YEAR = new Date().getFullYear()

const EMPTY: ClassFormValues = {
  course_id: "",
  lecturer_id: "",
  academic_year: String(CURRENT_YEAR),
  term: "",
  schedule_day: "",
  schedule_start_time: "",
  schedule_end_time: "",
  room: "",
}

const YEAR_OPTIONS = Array.from({ length: 6 }, (_, index) => {
  const year = CURRENT_YEAR - 3 + index
  return { value: String(year), label: formatAcademicYear(year) }
})
const DAY_OPTIONS = DAYS.map((day) => ({ value: day, label: day }))

export default function ClassFormModal({
  open,
  classItem,
  courses,
  classes = [],
  onClose,
  onSaved,
}: ClassFormModalProps) {
  const [values, setValues] = useState<ClassFormValues>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof ClassFormValues, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const creating = !classItem
  const lecturers = useAsync(
    () => (open && creating ? adminApi.users("lecturer") : Promise.resolve([])),
    [open, creating],
  )

  useEffect(() => {
    if (!open) return
    setValues(
      classItem
        ? {
            course_id: classItem.course.id,
            lecturer_id: classItem.lecturer.id,
            academic_year: String(classItem.academic_year),
            term: classItem.term,
            schedule_day: classItem.schedule_day ?? "",
            schedule_start_time: classItem.schedule_start_time?.slice(0, 5) ?? "",
            schedule_end_time: classItem.schedule_end_time?.slice(0, 5) ?? "",
            room: classItem.room ?? "",
          }
        : EMPTY,
    )
    setErrors({})
    setError(null)
    if (classItem) return
    let cancelled = false
    fetchCurrentPeriod()
      .then((period) => {
        if (cancelled) return
        setValues((current) =>
          current.term ? current : { ...current, academic_year: String(period.academic_year), term: period.term },
        )
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [open, classItem])

  const courseOptions = useMemo(
    () => courses.map((course) => ({ value: course.id, label: course.name, description: course.code })),
    [courses],
  )
  const assignedIds = useMemo(
    () => new Set(courses.find((course) => course.id === values.course_id)?.lecturers.map((item) => item.id) ?? []),
    [courses, values.course_id],
  )
  const lecturerOptions = (lecturers.data ?? [])
    .filter((lecturer) => lecturer.is_active && assignedIds.has(lecturer.id))
    .sort((a, b) => a.name.localeCompare(b.name, "id"))
    .map((lecturer) => ({
      value: lecturer.id,
      label: lecturer.name,
      description: lecturer.nip ? `NIP ${lecturer.nip}` : undefined,
    }))
  const lecturerPlaceholder = !values.course_id
    ? "Pilih mata kuliah terlebih dahulu"
    : lecturers.loading
      ? "Memuat dosen…"
      : lecturerOptions.length
        ? "Cari nama atau NIP dosen"
        : "Belum ada dosen aktif yang menjadi pengampu"
  const predictedLetter =
    creating && values.course_id && values.lecturer_id && values.term
      ? classLetter(
          nextClassIndex(classes, {
            courseId: values.course_id,
            lecturerId: values.lecturer_id,
            academicYear: Number(values.academic_year),
            term: values.term as Term,
          }),
        )
      : null
  const yearOptions = YEAR_OPTIONS.some((option) => option.value === values.academic_year)
    ? YEAR_OPTIONS
    : [...YEAR_OPTIONS, { value: values.academic_year, label: formatAcademicYear(Number(values.academic_year)) }]

  const setField = (field: keyof ClassFormValues) => (value: string) =>
    setValues((current) => ({ ...current, [field]: value }))

  const set = (field: keyof ClassFormValues) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = event.target.value
    setValues((current) => ({ ...current, [field]: value }))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateClassForm(values, creating)
    setErrors(found)
    setError(null)
    if (Object.keys(found).length > 0) return
    const schedule = {
      schedule_day: values.schedule_day || null,
      schedule_start_time: values.schedule_start_time || null,
      schedule_end_time: values.schedule_end_time || null,
      room: values.room.trim() || null,
    }
    setSaving(true)
    try {
      const saved = classItem
        ? await adminApi.updateClass(classItem.id, {
            ...schedule,
            academic_year: Number(values.academic_year),
            term: values.term as Term,
          })
        : await adminApi.createClass({
            ...schedule,
            course_id: values.course_id,
            lecturer_id: values.lecturer_id,
            academic_year: Number(values.academic_year),
            term: values.term as Term,
          })
      onSaved(saved, creating)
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
      title={creating ? "Tambah kelas" : "Edit kelas"}
      description={classItem ? classItem.name : "Huruf kelas diberikan otomatis."}
      size="lg"
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          {creating ? (
            <>
              <ComboboxField
                id="class-course"
                label="Mata kuliah"
                required
                placeholder="Cari nama atau kode mata kuliah"
                emptyText="Mata kuliah tidak ditemukan."
                options={courseOptions}
                value={values.course_id}
                onValueChange={(value) => setValues((current) => ({ ...current, course_id: value, lecturer_id: "" }))}
                error={errors.course_id}
                disabled={saving}
              />
              <ComboboxField
                id="class-lecturer"
                label="Dosen pengampu"
                required
                placeholder={lecturerPlaceholder}
                emptyText="Dosen tidak ditemukan."
                options={lecturerOptions}
                value={values.lecturer_id}
                onValueChange={setField("lecturer_id")}
                error={errors.lecturer_id ?? (lecturers.error ? getApiErrorMessage(lecturers.error) : undefined)}
                disabled={saving || !values.course_id || lecturerOptions.length === 0}
              />
            </>
          ) : (
            <div className="rounded-lg bg-surface-muted px-4 py-3 type-caption text-fg-secondary">
              {classItem.course.code} · {classItem.course.name} — {classItem.lecturer.name}. Mata kuliah, dosen, dan
              huruf kelas tidak dapat diubah.
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="class-year"
              label="Tahun akademik"
              required
              options={yearOptions}
              value={values.academic_year}
              onChange={set("academic_year")}
              error={errors.academic_year}
              disabled={saving}
            />
            <SelectField
              id="class-term"
              label="Semester"
              required
              placeholder="Pilih semester"
              options={toOptions(TERM_LABELS)}
              value={values.term}
              onChange={set("term")}
              error={errors.term}
              disabled={saving}
            />
          </div>
          <p className="-mt-2 type-caption text-fg-muted">
            Status kelas mengikuti periode akademik: Aktif bila periodenya sama dengan periode sekarang.
          </p>
          {predictedLetter && (
            <div className="rounded-lg bg-primary-50 px-4 py-3 type-caption text-primary-700">
              Kelas ini akan menjadi <span className="font-semibold">Kelas {predictedLetter}</span>
              {assignedIds.has(values.lecturer_id) ? "." : "; dosen akan ditambahkan sebagai pengampu mata kuliah ini."}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-4">
            <SelectField
              id="class-day"
              label="Hari"
              placeholder="Tidak diatur"
              options={DAY_OPTIONS}
              value={values.schedule_day}
              onChange={set("schedule_day")}
              disabled={saving}
            />
            <FormField
              id="class-start"
              type="time"
              label="Mulai"
              value={values.schedule_start_time}
              onChange={set("schedule_start_time")}
              disabled={saving}
            />
            <FormField
              id="class-end"
              type="time"
              label="Selesai"
              value={values.schedule_end_time}
              onChange={set("schedule_end_time")}
              error={errors.schedule_end_time}
              disabled={saving}
            />
            <FormField
              id="class-room"
              maxLength={LIMITS.room}
              label="Ruang"
              value={values.room}
              onChange={set("room")}
              disabled={saving}
            />
          </div>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {creating ? "Tambah kelas" : "Simpan perubahan"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
