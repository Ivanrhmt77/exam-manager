import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import ComboboxField from "@/shared/ComboboxField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import type { Course } from "@/shared/academic"
import { adminApi, type Assignment } from "@/features/admin/api"

type AssignmentFormModalProps = {
  open: boolean
  courses: Course[]
  assignments: Assignment[]
  onClose: () => void
  onSaved: (assignment: Assignment) => void
}

export default function AssignmentFormModal({ open, courses, assignments, onClose, onSaved }: AssignmentFormModalProps) {
  const lecturers = useAsync(() => (open ? adminApi.users("lecturer") : Promise.resolve([])), [open])
  const [courseId, setCourseId] = useState("")
  const [lecturerId, setLecturerId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setCourseId("")
    setLecturerId("")
    setError(null)
  }, [open])

  const courseOptions = useMemo(
    () => courses.map((course) => ({ value: course.id, label: course.name, description: course.code })),
    [courses],
  )
  const lecturerOptions = useMemo(() => {
    const assigned = new Set(assignments.filter((item) => item.course.id === courseId).map((item) => item.user.id))
    return (lecturers.data ?? [])
      .filter((user) => user.is_active && !assigned.has(user.id))
      .sort((a, b) => a.name.localeCompare(b.name, "id"))
      .map((user) => ({ value: user.id, label: user.name, description: user.nip ? `NIP ${user.nip}` : undefined }))
  }, [assignments, courseId, lecturers.data])

  const lecturerPlaceholder = !courseId
    ? "Pilih mata kuliah terlebih dahulu"
    : lecturers.loading
      ? "Memuat dosen…"
      : lecturerOptions.length
        ? "Cari nama atau NIP dosen"
        : "Semua dosen aktif sudah ditugaskan"

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!courseId || !lecturerId) {
      setError("Pilih mata kuliah dan dosen.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      onSaved(await adminApi.createAssignment(courseId, lecturerId))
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
      title="Tugaskan dosen"
      description="Dosen yang ditugaskan dapat mengakses mata kuliah ini dan dapat dipilih saat membuat kelasnya."
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <ComboboxField
            id="assignment-course"
            label="Mata kuliah"
            required
            placeholder="Cari nama atau kode mata kuliah"
            emptyText="Mata kuliah tidak ditemukan."
            options={courseOptions}
            value={courseId}
            onValueChange={(value) => {
              setCourseId(value)
              setLecturerId("")
            }}
            disabled={saving}
          />
          <ComboboxField
            id="assignment-lecturer"
            label="Dosen"
            required
            placeholder={lecturerPlaceholder}
            emptyText="Dosen tidak ditemukan."
            options={lecturerOptions}
            value={lecturerId}
            onValueChange={setLecturerId}
            error={lecturers.error ? getApiErrorMessage(lecturers.error) : undefined}
            disabled={saving || !courseId || lecturerOptions.length === 0}
          />
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            Tugaskan
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
