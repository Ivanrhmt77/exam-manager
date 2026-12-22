import { useMemo, useState } from "react"
import { useParams } from "react-router"
import { Pencil, UserMinus, UserPlus, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ClassInfo, ClassStatusBadge, ClassStudentsTable } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import RowActions from "@/shared/RowActions"
import { BulkDeleteDialog, SelectionControls, deleteEach, useSelection } from "@/shared/selection"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import type { ClassStudent } from "@/shared/academic"
import { adminApi, type AddStudentsResult } from "@/features/admin/api"
import AddStudentsModal from "@/features/admin/AddStudentsModal"
import ClassFormModal from "@/features/admin/ClassFormModal"

const CRUMBS = [{ label: "Kelas", to: "/admin/classes" }]

export default function ClassDetailPage() {
  const { id = "" } = useParams()
  const toast = useToast()
  const detail = useAsync(() => adminApi.classDetail(id), [id])
  const students = useAsync(() => adminApi.classStudents(id), [id])
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState<ClassStudent | null>(null)
  const [report, setReport] = useState<AddStudentsResult | null>(null)
  const [bulk, setBulk] = useState<ClassStudent[] | null>(null)
  const selection = useSelection(students.data ?? [])

  const enrolledIds = useMemo(() => new Set((students.data ?? []).map((entry) => entry.user.id)), [students.data])

  const refresh = () => {
    detail.reload()
    students.reload()
  }

  if (detail.error) {
    return (
      <Page>
        <PageHeader title="Kelas" breadcrumbs={CRUMBS} />
        <Panel>
          <ErrorState error={detail.error} onRetry={detail.reload} />
        </Panel>
      </Page>
    )
  }

  const item = detail.data

  return (
    <Page>
      <PageHeader
        breadcrumbs={CRUMBS}
        title={item?.name ?? "Memuat kelas…"}
        meta={item && <ClassStatusBadge status={item.status} />}
        description={item ? `${item.course.code} · ${item.course.name}` : undefined}
        actions={
          item && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              Ubah kelas
            </Button>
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="type-section-title text-fg">
            Peserta kelas <span className="type-body text-fg-muted tabular-nums">({students.data?.length ?? 0})</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <SelectionControls
              selection={selection}
              onDelete={() => setBulk(selection.selected)}
              deleteLabel="Keluarkan"
            />
            {!selection.active && (
              <Button onClick={() => setAdding(true)} disabled={!item}>
                <UserPlus aria-hidden="true" />
                Tambah peserta
              </Button>
            )}
          </div>
        </div>
        {students.loading && !students.data ? (
          <LoadingRows />
        ) : students.error ? (
          <ErrorState error={students.error} onRetry={students.reload} />
        ) : (students.data ?? []).length === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum ada peserta"
            action={
              <Button onClick={() => setAdding(true)} disabled={!item}>
                <UserPlus aria-hidden="true" />
                Tambah peserta
              </Button>
            }
          />
        ) : (
          <ClassStudentsTable
            students={students.data ?? []}
            selection={selection}
            renderAction={(entry) => (
              <RowActions
                name={entry.user.name}
                actions={[
                  { label: "Keluarkan dari kelas", icon: UserMinus, danger: true, onSelect: () => setRemoving(entry) },
                ]}
              />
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
          title={`Keluarkan ${removing.user.name}?`}
          description={`${removing.user.name} (${removing.user.nrp}) dikeluarkan dari ${item?.name ?? "kelas ini"}. Akun mahasiswanya tetap ada.`}
          confirmLabel="Keluarkan"
          onConfirm={async () => {
            await adminApi.removeStudent(id, removing.user.id)
            toast(`${removing.user.name} dikeluarkan dari kelas.`)
            refresh()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
      <BulkDeleteDialog
        items={bulk}
        noun="peserta"
        nameOf={(entry) => `${entry.user.name} (${entry.user.nrp ?? "-"})`}
        consequences={["Peserta terpilih dikeluarkan dari kelas ini; akun mahasiswanya tetap ada."]}
        requirePhrase={false}
        verb={{ label: "Keluarkan", running: "Mengeluarkan", done: "dikeluarkan" }}
        run={(items, progress) =>
          deleteEach(
            items,
            (entry) => entry.user.name,
            (entry) => adminApi.removeStudent(id, entry.user.id),
            progress,
          )
        }
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          if (outcome.deleted > 0) toast(`${outcome.deleted} peserta dikeluarkan dari kelas.`)
          selection.clear()
          refresh()
        }}
      />
    </Page>
  )
}
