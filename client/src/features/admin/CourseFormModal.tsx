import { useEffect, useState, type ChangeEvent, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import SelectField from "@/shared/SelectField"
import {
  CATEGORY_LABELS,
  DELIVERY_LABELS,
  toOptions,
  type Course,
  type CourseCategory,
  type DeliveryType,
} from "@/shared/academic"
import { adminApi } from "@/features/admin/api"
import { validateCourseForm, type CourseFormValues } from "@/features/admin/validation"

type CourseFormModalProps = {
  open: boolean
  course: Course | null
  onClose: () => void
  onSaved: (course: Course, created: boolean) => void
}

const EMPTY: CourseFormValues = {
  code: "",
  name: "",
  description: "",
  credits: "",
  category: "",
  delivery_type: "",
  study_program: "",
  department: "",
}

export default function CourseFormModal({ open, course, onClose, onSaved }: CourseFormModalProps) {
  const [values, setValues] = useState<CourseFormValues>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof CourseFormValues, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setValues(
      course
        ? {
            code: course.code,
            name: course.name,
            description: course.description ?? "",
            credits: String(course.credits),
            category: course.category,
            delivery_type: course.delivery_type,
            study_program: course.study_program ?? "",
            department: course.department ?? "",
          }
        : EMPTY,
    )
    setErrors({})
    setError(null)
  }, [open, course])

  const set = (field: keyof CourseFormValues) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateCourseForm(values)
    setErrors(found)
    setError(null)
    if (Object.keys(found).length > 0) return
    const input = {
      code: values.code.trim(),
      name: values.name.trim(),
      description: values.description.trim() || null,
      credits: Number(values.credits),
      category: values.category as CourseCategory,
      delivery_type: values.delivery_type as DeliveryType,
      study_program: values.study_program.trim() || null,
      department: values.department.trim() || null,
    }
    setSaving(true)
    try {
      const saved = course ? await adminApi.updateCourse(course.id, input) : await adminApi.createCourse(input)
      onSaved(saved, !course)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={() => !saving && onClose()} title={course ? "Ubah mata kuliah" : "Tambah mata kuliah"} size="lg">
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="course-code" label="Kode" required value={values.code} onChange={set("code")} error={errors.code} disabled={saving} />
            <div className="sm:col-span-2">
              <FormField id="course-name" label="Nama mata kuliah" required value={values.name} onChange={set("name")} error={errors.name} disabled={saving} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              id="course-credits"
              label="SKS"
              type="number"
              min={0}
              max={24}
              required
              value={values.credits}
              onChange={set("credits")}
              error={errors.credits}
              disabled={saving}
            />
            <SelectField
              id="course-category"
              label="Kategori"
              required
              placeholder="Pilih kategori"
              options={toOptions(CATEGORY_LABELS)}
              value={values.category}
              onChange={set("category")}
              error={errors.category}
              disabled={saving}
            />
            <SelectField
              id="course-delivery"
              label="Sifat perkuliahan"
              required
              placeholder="Pilih sifat"
              options={toOptions(DELIVERY_LABELS)}
              value={values.delivery_type}
              onChange={set("delivery_type")}
              error={errors.delivery_type}
              disabled={saving}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="course-study-program"
              label="Program studi"
              maxLength={255}
              value={values.study_program}
              onChange={set("study_program")}
              placeholder="Mis. D4 Teknik Informatika"
              disabled={saving}
            />
            <FormField
              id="course-department"
              label="Departemen"
              maxLength={255}
              value={values.department}
              onChange={set("department")}
              placeholder="Mis. Teknik Informatika dan Komputer"
              disabled={saving}
            />
          </div>
          <p className="-mt-2 type-body-sm text-neutral-500">Ditampilkan di kop naskah ujian. Boleh dikosongkan.</p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="course-description" className="type-label-md text-neutral-700">
              Deskripsi
            </Label>
            <textarea
              id="course-description"
              rows={3}
              value={values.description}
              onChange={set("description")}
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
            {course ? "Simpan perubahan" : "Tambah mata kuliah"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
