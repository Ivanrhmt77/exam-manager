import { useMemo, useState } from "react"
import { Link } from "react-router"
import { CalendarX, FileUp, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { matchesQuery, paginate } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ClassStatusBadge } from "@/shared/ClassViews"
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
import {
  CLASS_STATUS_LABELS,
  formatPeriod,
  formatSchedule,
  periodOptions,
  programLabels,
  toOptions,
  type ClassItem,
} from "@/shared/academic"
import { adminApi } from "@/features/admin/api"
import ClassFormModal from "@/features/admin/ClassFormModal"
import { ClassImportModal } from "@/features/admin/EntityImportModals"

export default function ClassesPage() {
  const toast = useToast()
  const classes = useAsync(adminApi.classes, [])
  const courses = useAsync(adminApi.courses, [])
  const [query, setQuery] = useState("")
  const [period, setPeriod] = useState("")
  const [status, setStatus] = useState("")
  const [program, setProgram] = useState("")
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ClassItem | null>(null)
  const [deleting, setDeleting] = useState<ClassItem | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [bulk, setBulk] = useState<ClassItem[] | null>(null)

  const periods = useMemo(() => periodOptions(classes.data ?? []), [classes.data])
  const filtered = useMemo(
    () =>
      (classes.data ?? []).filter(
        (item) =>
          matchesQuery(query, item.name, item.course.code, item.course.name, item.lecturer.name, programLabels(item)) &&
          (!period || `${item.academic_year}:${item.term}` === period) &&
          (!status || item.status === status) &&
          (!program || item.study_programs.some((entry) => entry.id === program)),
      ),
    [classes.data, query, period, status, program],
  )
  const programOptions = useMemo(() => {
    const options = new Map<string, string>()
    for (const item of classes.data ?? []) for (const entry of item.study_programs) options.set(entry.id, entry.label)
    return Array.from(options, ([value, label]) => ({ value, label })).sort((a, b) =>
      a.label.localeCompare(b.label, "id"),
    )
  }, [classes.data])
  const view = paginate(filtered, page)
  const selection = useSelection(filtered)
  const openForm = (item: ClassItem | null) => {
    setEditing(item)
    setFormOpen(true)
  }
  const afterDelete = () => {
    classes.reload()
    courses.reload()
  }
  const resetPage =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value)
      setPage(1)
    }

  return (
    <Page>
      <PageHeader
        title="Kelas"
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp aria-hidden="true" />
              Import
            </Button>
            <Button onClick={() => openForm(null)} disabled={!courses.data}>
              <Plus aria-hidden="true" />
              Tambah kelas
            </Button>
          </>
        }
      />
      <Panel>
        <PanelToolbar>
          <SearchInput value={query} onChange={resetPage(setQuery)} placeholder="Cari kelas, mata kuliah, atau dosen" />
          <div className="w-56">
            <SelectField
              id="class-program-filter"
              aria-label="Filter program studi"
              placeholder="Semua program studi"
              options={programOptions}
              value={program}
              onChange={(event) => resetPage(setProgram)(event.target.value)}
            />
          </div>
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
          <div className="ml-auto">
            <SelectionControls selection={selection} onDelete={() => setBulk(selection.selected)} />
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
                : "Kelas dibuat untuk dosen yang sudah terdaftar di halaman Pengampu Mata Kuliah."
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={selection} label="Pilih semua kelas" />
                  <Th>Kelas</Th>
                  <Th>Dosen</Th>
                  <Th>Periode</Th>
                  <Th>Jadwal</Th>
                  <Th>Peserta</Th>
                  <Th>Status</Th>
                  <Th>
                    <span className="sr-only">Aksi</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {view.items.map((item) => (
                  <Tr key={item.id} selected={selection.isSelected(item.id)}>
                    <SelectCell selection={selection} item={item} label={`Pilih ${item.name}`} />
                    <Td>
                      <Link to={`/admin/classes/${item.id}`} className="font-medium text-primary-700 hover:underline">
                        {item.name}
                      </Link>
                      <p className="type-caption text-fg-muted">
                        {item.course.code}
                        {item.study_programs.length > 0 ? ` · ${programLabels(item)}` : ""}
                      </p>
                    </Td>
                    <Td>{item.lecturer.name}</Td>
                    <Td>{formatPeriod(item.academic_year, item.term)}</Td>
                    <Td>
                      {formatSchedule(item)}
                      {item.room && <p className="type-caption text-fg-muted">{item.room}</p>}
                    </Td>
                    <Td className="tabular-nums">{item.student_count}</Td>
                    <Td>
                      <ClassStatusBadge status={item.status} />
                    </Td>
                    <Td>
                      <RowActions
                        name={item.name}
                        primary={{ label: "Edit", icon: Pencil, onClick: () => openForm(item) }}
                        actions={[
                          { label: "Hapus kelas", icon: Trash2, danger: true, onSelect: () => setDeleting(item) },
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
          courses.reload()
        }}
      />
      <ClassImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(created) => {
          if (created > 0) toast(`${created} kelas berhasil di-import.`)
          classes.reload()
          courses.reload()
        }}
      />
      {deleting && (
        <ConfirmDialog
          open
          title={`Hapus kelas ${deleting.name}?`}
          description={`${deleting.course.name} · ${formatPeriod(deleting.academic_year, deleting.term)}. Akun mahasiswa tidak ikut terhapus.`}
          consequences={[
            `Daftar ${deleting.student_count} peserta kelas ini ikut terhapus.`,
            "Kelas ini dikeluarkan dari ujian yang memakainya.",
          ]}
          requirePhrase
          confirmLabel="Hapus kelas"
          onConfirm={async () => {
            await adminApi.deleteClass(deleting.id)
            toast(`${deleting.name} dihapus.`)
            afterDelete()
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      <BulkDeleteDialog
        items={bulk}
        noun="kelas"
        nameOf={(item) => `${item.name} · ${formatPeriod(item.academic_year, item.term)}`}
        consequences={[
          "Daftar peserta kelas terpilih ikut terhapus; akun mahasiswa tetap ada.",
          "Kelas terpilih dikeluarkan dari ujian yang memakainya.",
        ]}
        requirePhrase
        run={(items, progress) =>
          deleteEach(
            items,
            (item) => item.name,
            (item) => adminApi.deleteClass(item.id),
            progress,
          )
        }
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          if (outcome.deleted > 0) toast(`${outcome.deleted} kelas dihapus.`)
          selection.clear()
          afterDelete()
        }}
      />
    </Page>
  )
}
