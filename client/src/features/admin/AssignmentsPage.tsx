import { useMemo, useState } from "react"
import { Link } from "react-router"
import { Plus, Trash2, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { matchesQuery, paginate } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import Pagination from "@/shared/Pagination"
import SearchInput from "@/shared/SearchInput"
import SelectField from "@/shared/SelectField"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { adminApi, type Assignment } from "@/features/admin/api"
import AssignmentFormModal from "@/features/admin/AssignmentFormModal"

export default function AssignmentsPage() {
  const toast = useToast()
  const assignments = useAsync(adminApi.assignments, [])
  const courses = useAsync(adminApi.courses, [])
  const [query, setQuery] = useState("")
  const [courseId, setCourseId] = useState("")
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [removing, setRemoving] = useState<Assignment | null>(null)

  const courseOptions = useMemo(
    () => (courses.data ?? []).map((course) => ({ value: course.id, label: `${course.code} · ${course.name}` })),
    [courses.data],
  )
  const filtered = useMemo(
    () =>
      (assignments.data ?? []).filter(
        (item) =>
          matchesQuery(query, item.user.name, item.user.nip ?? "", item.course.code, item.course.name) &&
          (!courseId || item.course.id === courseId),
      ),
    [assignments.data, query, courseId],
  )
  const view = paginate(filtered, page)

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Penugasan Dosen"
        description="Hubungan dosen dan mata kuliah yang diampunya. Kelas hanya dapat dibuat untuk dosen yang sudah ditugaskan."
        actions={
          <Button onClick={() => setFormOpen(true)} disabled={!courses.data}>
            <Plus aria-hidden="true" />
            Tugaskan dosen
          </Button>
        }
      />
      <Panel>
        <PanelToolbar>
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value)
              setPage(1)
            }}
            placeholder="Cari dosen, NIP, atau mata kuliah"
          />
          <div className="w-64">
            <SelectField
              id="assignment-course-filter"
              aria-label="Filter mata kuliah"
              placeholder="Semua mata kuliah"
              options={courseOptions}
              value={courseId}
              onChange={(event) => {
                setCourseId(event.target.value)
                setPage(1)
              }}
            />
          </div>
        </PanelToolbar>
        {assignments.loading && !assignments.data ? (
          <LoadingRows />
        ) : assignments.error ? (
          <ErrorState error={assignments.error} onRetry={assignments.reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={UserX}
            title={assignments.data?.length ? "Tidak ada hasil" : "Belum ada penugasan"}
            description={
              assignments.data?.length ? "Ubah kata kunci atau filter." : "Tugaskan dosen ke mata kuliah sebelum membuat kelas."
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Dosen</Th>
                  <Th>Mata kuliah</Th>
                  <Th>Kelas</Th>
                  <Th className="text-right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {view.items.map((item) => (
                  <Tr key={item.id}>
                    <Td>
                      <p className="font-medium text-neutral-900">{item.user.name}</p>
                      <p className="type-body-sm text-neutral-500">
                        NIP {item.user.nip ?? "-"}
                        {!item.user.is_active && " · Nonaktif"}
                      </p>
                    </Td>
                    <Td>
                      <p className="text-neutral-900">{item.course.name}</p>
                      <p className="type-code text-neutral-500">{item.course.code}</p>
                    </Td>
                    <Td className="tabular-nums">
                      {item.class_count > 0 ? (
                        <Link to="/admin/classes" className="text-primary-700 hover:underline">
                          {item.class_count} kelas
                        </Link>
                      ) : (
                        <span className="text-neutral-400">Belum ada</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex justify-end">
                        <Button
                          variant="ghost-danger"
                          size="icon-sm"
                          onClick={() => setRemoving(item)}
                          aria-label={`Lepas ${item.user.name} dari ${item.course.name}`}
                          title="Lepas penugasan"
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={view.page} pages={view.pages} start={view.start} shown={view.items.length} total={filtered.length} onChange={setPage} />
          </>
        )}
      </Panel>

      <AssignmentFormModal
        open={formOpen}
        courses={courses.data ?? []}
        assignments={assignments.data ?? []}
        onClose={() => setFormOpen(false)}
        onSaved={(saved) => {
          setFormOpen(false)
          toast(`${saved.user.name} ditugaskan ke ${saved.course.name}.`)
          assignments.reload()
        }}
      />
      {removing && (
        <ConfirmDialog
          open
          title="Lepas dosen dari mata kuliah?"
          description={
            removing.class_count > 0
              ? `${removing.user.name} tidak lagi mengampu ${removing.course.name}. ${removing.class_count} kelasnya ikut terhapus beserta daftar pesertanya. Materi dan soal dosen tidak terhapus.`
              : `${removing.user.name} tidak lagi mengampu ${removing.course.name} dan tidak dapat mengakses mata kuliah ini. Materi dan soal dosen tidak terhapus.`
          }
          confirmLabel="Lepas penugasan"
          onConfirm={async () => {
            await adminApi.deleteAssignment(removing.id)
            toast(`${removing.user.name} dilepas dari ${removing.course.name}.`)
            assignments.reload()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  )
}
