import { useMemo, useState } from "react"
import { Link } from "react-router"
import { CalendarX, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { matchesQuery, paginate } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ClassStatusBadge } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import Pagination from "@/shared/Pagination"
import SearchInput from "@/shared/SearchInput"
import SelectField from "@/shared/SelectField"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { CLASS_STATUS_LABELS, formatPeriod, formatSchedule, periodOptions, toOptions, type ClassItem } from "@/shared/academic"
import { adminApi } from "@/features/admin/api"
import ClassFormModal from "@/features/admin/ClassFormModal"

export default function ClassesPage() {
  const toast = useToast()
  const classes = useAsync(adminApi.classes, [])
  const courses = useAsync(adminApi.courses, [])
  const [query, setQuery] = useState("")
  const [period, setPeriod] = useState("")
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ClassItem | null>(null)
  const [deleting, setDeleting] = useState<ClassItem | null>(null)

  const periods = useMemo(() => periodOptions(classes.data ?? []), [classes.data])
  const filtered = useMemo(
    () =>
      (classes.data ?? []).filter(
        (item) =>
          matchesQuery(query, item.name, item.course.code, item.course.name, item.lecturer.name) &&
          (!period || `${item.academic_year}:${item.term}` === period) &&
          (!status || item.status === status),
      ),
    [classes.data, query, period, status],
  )
  const view = paginate(filtered, page)
  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Kelas"
        description="Kelola kelas per periode dan pesertanya."
        actions={
          <Button
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
            disabled={!courses.data}
          >
            <Plus aria-hidden="true" />
            Tambah kelas
          </Button>
        }
      />
      <Panel>
        <PanelToolbar>
          <SearchInput value={query} onChange={resetPage(setQuery)} placeholder="Cari kelas, mata kuliah, atau dosen" />
          <div className="w-48">
            <SelectField
              id="period-filter"
              aria-label="Filter periode"
              placeholder="Semua periode"
              options={periods}
              value={period}
              onChange={(event) => resetPage(setPeriod)(event.target.value)}
            />
          </div>
          <div className="w-40">
            <SelectField
              id="class-status-filter"
              aria-label="Filter status"
              placeholder="Semua status"
              options={toOptions(CLASS_STATUS_LABELS)}
              value={status}
              onChange={(event) => resetPage(setStatus)(event.target.value)}
            />
          </div>
        </PanelToolbar>
        {classes.loading && !classes.data ? (
          <LoadingRows />
        ) : classes.error ? (
          <ErrorState error={classes.error} onRetry={classes.reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={CalendarX}
            title={classes.data?.length ? "Tidak ada hasil" : "Belum ada kelas"}
            description={
              classes.data?.length
                ? "Ubah kata kunci atau filter."
                : "Tugaskan dosen ke mata kuliah terlebih dahulu, lalu buat kelasnya."
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Kelas</Th>
                  <Th>Dosen</Th>
                  <Th>Periode</Th>
                  <Th>Jadwal</Th>
                  <Th>Peserta</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {view.items.map((item) => (
                  <Tr key={item.id}>
                    <Td>
                      <Link to={`/admin/classes/${item.id}`} className="font-medium text-primary-700 hover:underline">
                        {item.name}
                      </Link>
                      <p className="type-body-sm text-neutral-500">{item.course.code}</p>
                    </Td>
                    <Td>{item.lecturer.name}</Td>
                    <Td>{formatPeriod(item.academic_year, item.term)}</Td>
                    <Td>
                      {formatSchedule(item)}
                      {item.room && <p className="type-body-sm text-neutral-500">{item.room}</p>}
                    </Td>
                    <Td className="tabular-nums">{item.student_count}</Td>
                    <Td>
                      <ClassStatusBadge status={item.status} />
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setEditing(item)
                            setFormOpen(true)
                          }}
                          aria-label={`Ubah ${item.name}`}
                          title="Ubah"
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleting(item)}
                          aria-label={`Hapus ${item.name}`}
                          title="Hapus"
                          className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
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

      <ClassFormModal
        open={formOpen}
        classItem={editing}
        courses={courses.data ?? []}
        classes={classes.data ?? []}
        onClose={() => setFormOpen(false)}
        onSaved={(saved, created) => {
          setFormOpen(false)
          toast(created ? `${saved.name} dibuat.` : `${saved.name} diperbarui.`)
          classes.reload()
        }}
      />
      {deleting && (
        <ConfirmDialog
          open
          title="Hapus kelas?"
          description={`${deleting.name} (${formatPeriod(deleting.academic_year, deleting.term)}) beserta ${deleting.student_count} peserta terdaftar akan dihapus permanen. Akun mahasiswa tidak ikut terhapus.`}
          confirmLabel="Hapus"
          onConfirm={async () => {
            await adminApi.deleteClass(deleting.id)
            toast(`${deleting.name} dihapus.`)
            classes.reload()
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
