import { useMemo, useState } from "react"
import { Link } from "react-router"
import { Plus, Trash2, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { matchesQuery, paginate } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import RowActions from "@/shared/RowActions"
import {
  BulkDeleteDialog,
  SelectAllCell,
  SelectCell,
  SelectionControls,
  deleteEach,
  useSelection,
} from "@/shared/selection"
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
  const [bulk, setBulk] = useState<Assignment[] | null>(null)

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
  const selection = useSelection(filtered)

  return (
    <Page>
      <PageHeader
        title="Pengampu Mata Kuliah"
        description="Dosen hanya dapat mengakses mata kuliah dan mengajar kelas setelah menjadi pengampu mata kuliah tersebut."
        actions={
          <Button onClick={() => setFormOpen(true)} disabled={!courses.data}>
            <Plus aria-hidden="true" />
            Tambah pengampu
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
          <div className="ml-auto">
            <SelectionControls selection={selection} onDelete={() => setBulk(selection.selected)} />
          </div>
        </PanelToolbar>
        {assignments.loading && !assignments.data ? (
          <LoadingRows />
        ) : assignments.error ? (
          <ErrorState error={assignments.error} onRetry={assignments.reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={UserX}
            title={assignments.data?.length ? "Tidak ada hasil" : "Belum ada pengampu"}
            description={assignments.data?.length ? "Ubah kata kunci atau filter." : undefined}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={selection} label="Pilih semua pengampu" />
                  <Th>Dosen</Th>
                  <Th>Mata kuliah</Th>
                  <Th>Kelas</Th>
                  <Th>
                    <span className="sr-only">Aksi</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {view.items.map((item) => (
                  <Tr key={item.id} selected={selection.isSelected(item.id)}>
                    <SelectCell
                      selection={selection}
                      item={item}
                      label={`Pilih ${item.user.name} sebagai pengampu ${item.course.name}`}
                    />
                    <Td>
                      <p className="font-medium text-fg">{item.user.name}</p>
                      <p className="type-caption text-fg-muted">
                        NIP {item.user.nip ?? "-"}
                        {!item.user.is_active && " · Nonaktif"}
                      </p>
                    </Td>
                    <Td>
                      <p className="text-fg">{item.course.name}</p>
                      <p className="type-code text-fg-muted">{item.course.code}</p>
                    </Td>
                    <Td className="tabular-nums">
                      {item.class_count > 0 ? (
                        <Link to="/admin/classes" className="text-primary-700 hover:underline">
                          {item.class_count} kelas
                        </Link>
                      ) : (
                        <span className="text-fg-subtle">Belum ada</span>
                      )}
                    </Td>
                    <Td>
                      <RowActions
                        name={`${item.user.name} di ${item.course.name}`}
                        actions={[
                          { label: "Hapus pengampu", icon: Trash2, danger: true, onSelect: () => setRemoving(item) },
                        ]}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination
              page={view.page}
              pages={view.pages}
              start={view.start}
              shown={view.items.length}
              total={filtered.length}
              onChange={setPage}
            />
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
          toast(`${saved.user.name} menjadi pengampu ${saved.course.name}.`)
          assignments.reload()
        }}
      />
      {removing && (
        <ConfirmDialog
          open
          title={`Hapus ${removing.user.name} dari pengampu ${removing.course.name}?`}
          description="Dosen tidak lagi dapat mengakses mata kuliah ini. Materi dan soal yang sudah dibuatnya tetap tersimpan."
          consequences={
            removing.class_count > 0
              ? [`${removing.class_count} kelas dosen ini ikut terhapus beserta daftar pesertanya.`]
              : undefined
          }
          requirePhrase={removing.class_count > 0}
          confirmLabel="Hapus pengampu"
          onConfirm={async () => {
            await adminApi.deleteAssignment(removing.id)
            toast(`${removing.user.name} tidak lagi menjadi pengampu ${removing.course.name}.`)
            assignments.reload()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
      <BulkDeleteDialog
        items={bulk}
        noun="pengampu"
        nameOf={(item) => `${item.user.name} · ${item.course.name}`}
        consequences={[
          "Dosen terpilih tidak lagi dapat mengakses mata kuliahnya.",
          "Kelas dosen pada mata kuliah tersebut ikut terhapus beserta daftar pesertanya.",
        ]}
        requirePhrase={(bulk ?? []).some((item) => item.class_count > 0) || undefined}
        run={(items, progress) =>
          deleteEach(
            items,
            (item) => `${item.user.name} · ${item.course.name}`,
            (item) => adminApi.deleteAssignment(item.id),
            progress,
          )
        }
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          if (outcome.deleted > 0) toast(`${outcome.deleted} pengampu dihapus.`)
          selection.clear()
          assignments.reload()
        }}
      />
    </Page>
  )
}
