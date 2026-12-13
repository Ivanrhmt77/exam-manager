import { useMemo, useState } from "react"
import { Loader2, Trash2, UserPlus, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import Modal, { ModalBody } from "@/shared/Modal"
import ComboboxField from "@/shared/ComboboxField"
import type { Course } from "@/shared/academic"
import { adminApi, type Assignment } from "@/features/admin/api"

type CourseLecturersModalProps = {
  course: Course | null
  onClose: () => void
  onChanged: () => void
}

export default function CourseLecturersModal({ course, onClose, onChanged }: CourseLecturersModalProps) {
  const courseId = course?.id ?? ""
  const assignments = useAsync(() => (courseId ? adminApi.assignments(courseId) : Promise.resolve([])), [courseId])
  const lecturers = useAsync(() => (courseId ? adminApi.users("lecturer") : Promise.resolve([])), [courseId])
  const [selected, setSelected] = useState("")
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Assignment | null>(null)

  const available = useMemo(() => {
    const assigned = new Set((assignments.data ?? []).map((item) => item.user.id))
    return (lecturers.data ?? [])
      .filter((user) => !assigned.has(user.id) && user.is_active)
      .sort((a, b) => a.name.localeCompare(b.name, "id"))
      .map((user) => ({ value: user.id, label: user.name, description: user.nip ? `NIP ${user.nip}` : undefined }))
  }, [assignments.data, lecturers.data])

  const add = async () => {
    if (!course || !selected) return
    setAdding(true)
    setError(null)
    try {
      await adminApi.assignLecturer(course.id, selected)
      setSelected("")
      assignments.reload()
      onChanged()
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  const close = () => {
    setSelected("")
    setError(null)
    onClose()
  }

  return (
    <Modal
      open={Boolean(course)}
      onClose={close}
      title="Dosen pengampu"
      description={course ? `${course.code} · ${course.name}` : undefined}
      size="lg"
    >
      <ModalBody>
        {error && <Alert variant="error">{error}</Alert>}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <ComboboxField
              id="assign-lecturer"
              label="Tugaskan dosen"
              placeholder={lecturers.loading ? "Memuat dosen…" : available.length ? "Cari nama atau NIP dosen" : "Semua dosen aktif sudah ditugaskan"}
              emptyText="Dosen tidak ditemukan."
              options={available}
              value={selected}
              onValueChange={setSelected}
              disabled={adding || available.length === 0}
            />
          </div>
          <Button onClick={add} disabled={!selected || adding} className="h-11">
            {adding ? <Loader2 className="animate-spin" aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
            Tugaskan
          </Button>
        </div>
        <div className="overflow-hidden rounded-xl border border-neutral-200">
          {assignments.loading && !assignments.data ? (
            <LoadingRows rows={3} />
          ) : assignments.error ? (
            <ErrorState error={assignments.error} onRetry={assignments.reload} />
          ) : (assignments.data ?? []).length === 0 ? (
            <EmptyState icon={UserX} title="Belum ada dosen pengampu" description="Dosen hanya dapat mengakses mata kuliah yang ditugaskan kepadanya." />
          ) : (
            <ul className="divide-y divide-neutral-100">
              {(assignments.data ?? []).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate type-label-lg text-neutral-900">{item.user.name}</p>
                    <p className="type-body-sm text-neutral-500">NIP {item.user.nip ?? "-"}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setRemoving(item)}
                    aria-label={`Lepas ${item.user.name}`}
                    title="Lepas penugasan"
                    className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </ModalBody>
      {removing && course && (
        <ConfirmDialog
          open
          title="Lepas dosen dari mata kuliah?"
          description={`${removing.user.name} tidak lagi mengampu ${course.name}. Semua kelas milik penugasan ini ikut terhapus beserta daftar pesertanya.`}
          confirmLabel="Lepas penugasan"
          onConfirm={async () => {
            await adminApi.unassignLecturer(course.id, removing.user.id)
            assignments.reload()
            onChanged()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </Modal>
  )
}
