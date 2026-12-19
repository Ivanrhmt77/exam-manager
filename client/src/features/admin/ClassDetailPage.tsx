import { useMemo, useState } from "react"
import { useParams } from "react-router"
import { Pencil, UserMinus, UserPlus, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import BackLink from "@/shared/BackLink"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ClassInfo, ClassStatusBadge, ClassStudentsTable } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import type { ClassStudent } from "@/shared/academic"
import { adminApi, type AddStudentsResult } from "@/features/admin/api"
import AddStudentsModal from "@/features/admin/AddStudentsModal"
import ClassFormModal from "@/features/admin/ClassFormModal"

export default function ClassDetailPage() {
  const { id = "" } = useParams()
  const toast = useToast()
  const detail = useAsync(() => adminApi.classDetail(id), [id])
  const students = useAsync(() => adminApi.classStudents(id), [id])
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState<ClassStudent | null>(null)
  const [report, setReport] = useState<AddStudentsResult | null>(null)

  const enrolledIds = useMemo(() => new Set((students.data ?? []).map((entry) => entry.user.id)), [students.data])

  const refresh = () => {
    detail.reload()
    students.reload()
  }

  if (detail.error) {
    return (
      <div className="space-y-5 p-6">
        <BackLink to="/admin/classes">Kembali ke daftar kelas</BackLink>
        <Panel>
          <ErrorState error={detail.error} onRetry={detail.reload} />
        </Panel>
      </div>
    )
  }

  const item = detail.data

  return (
    <div className="space-y-5 p-6">
      <BackLink to="/admin/classes">Kembali ke daftar kelas</BackLink>
      <PageHeader
        title={item?.name ?? "Memuat kelas…"}
        description={item ? `${item.course.code} · ${item.course.name}` : undefined}
        actions={
          item && (
            <>
              <ClassStatusBadge status={item.status} />
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" />
                Ubah kelas
              </Button>
            </>
          )
        }
      />
      {item && <ClassInfo item={item} />}

      {report && (report.already_enrolled.length > 0 || report.not_found.length > 0) && (
        <Alert variant="info">
          <p>{report.added.length} peserta ditambahkan.</p>
          {report.already_enrolled.length > 0 && <p>Sudah terdaftar: {report.already_enrolled.join(", ")}</p>}
          {report.not_found.length > 0 && <p>NRP tidak ditemukan: {report.not_found.join(", ")}</p>}
        </Alert>
      )}

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3">
          <h2 className="type-title-md text-neutral-900">Peserta kelas</h2>
          <Button onClick={() => setAdding(true)} disabled={!item}>
            <UserPlus aria-hidden="true" />
            Tambah peserta
          </Button>
        </div>
        {students.loading && !students.data ? (
          <LoadingRows />
        ) : students.error ? (
          <ErrorState error={students.error} onRetry={students.reload} />
        ) : (students.data ?? []).length === 0 ? (
          <EmptyState icon={Users} title="Belum ada peserta" description="Tambahkan mahasiswa satu per satu atau tempel daftar NRP." />
        ) : (
          <ClassStudentsTable
            students={students.data ?? []}
            renderAction={(entry) => (
              <Button
                variant="ghost-danger"
                size="icon-sm"
                onClick={() => setRemoving(entry)}
                aria-label={`Keluarkan ${entry.user.name}`}
                title="Keluarkan dari kelas"
              >
                <UserMinus aria-hidden="true" />
              </Button>
            )}
          />
        )}
      </Panel>

      <AddStudentsModal
        open={adding}
        classId={id}
        enrolledIds={enrolledIds}
        onClose={() => setAdding(false)}
        onAdded={(result) => {
          setAdding(false)
          setReport(result)
          toast(`${result.added.length} peserta ditambahkan.`)
          refresh()
        }}
      />
      {item && (
        <ClassFormModal
          open={editing}
          classItem={item}
          courses={[]}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false)
            toast(`${saved.name} diperbarui.`)
            detail.reload()
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          open
          title="Keluarkan peserta?"
          description={`${removing.user.name} (${removing.user.nrp}) dikeluarkan dari ${item?.name ?? "kelas ini"}. Akun mahasiswa tidak terhapus.`}
          confirmLabel="Keluarkan"
          onConfirm={async () => {
            await adminApi.removeStudent(id, removing.user.id)
            toast(`${removing.user.name} dikeluarkan dari kelas.`)
            refresh()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  )
}
