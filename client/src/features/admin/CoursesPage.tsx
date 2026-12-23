import { useMemo, useState } from "react"
import { BookX, FileUp, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { matchesQuery, paginate } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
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
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { DELIVERY_LABELS, type Course } from "@/shared/academic"
import { adminApi } from "@/features/admin/api"
import CourseFormModal from "@/features/admin/CourseFormModal"
import { CourseImportModal } from "@/features/admin/EntityImportModals"

export default function CoursesPage() {
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(adminApi.courses, [])
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Course | null>(null)
  const [deleting, setDeleting] = useState<Course | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [bulk, setBulk] = useState<Course[] | null>(null)

  const filtered = useMemo(
    () => (data ?? []).filter((course) => matchesQuery(query, course.code, course.name)),
    [data, query],
  )
  const view = paginate(filtered, page)
  const selection = useSelection(filtered)
  const openForm = (course: Course | null) => {
    setEditing(course)
    setFormOpen(true)
  }

  return (
    <Page>
      <PageHeader
        title="Mata Kuliah"
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp aria-hidden="true" />
              Import
            </Button>
            <Button onClick={() => openForm(null)}>
              <Plus aria-hidden="true" />
              Tambah mata kuliah
            </Button>
          </>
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
            placeholder="Cari kode atau nama"
          />
          <div className="ml-auto">
            <SelectionControls selection={selection} onDelete={() => setBulk(selection.selected)} />
          </div>
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={BookX}
            title={data?.length ? "Tidak ada hasil" : "Belum ada mata kuliah"}
            description={data?.length ? "Ubah kata kunci pencarian." : undefined}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={selection} label="Pilih semua mata kuliah" />
                  <Th>Kode</Th>
                  <Th>Nama</Th>
                  <Th>SKS</Th>
                  <Th>Kategori</Th>
                  <Th>Sifat</Th>
                  <Th>
                    <span className="sr-only">Aksi</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {view.items.map((course) => (
                  <Tr key={course.id} selected={selection.isSelected(course.id)}>
                    <SelectCell selection={selection} item={course} label={`Pilih ${course.name}`} />
                    <Td className="type-code text-fg">{course.code}</Td>
                    <Td className="font-medium text-fg">{course.name}</Td>
                    <Td className="tabular-nums">{course.credits}</Td>
                    <Td>
                      <Badge>{course.category}</Badge>
                    </Td>
                    <Td>{DELIVERY_LABELS[course.delivery_type]}</Td>
                    <Td>
                      <RowActions
                        name={course.name}
                        primary={{ label: "Edit", icon: Pencil, onClick: () => openForm(course) }}
                        actions={[
                          {
                            label: "Hapus mata kuliah",
                            icon: Trash2,
                            danger: true,
                            onSelect: () => setDeleting(course),
                          },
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

      <CourseFormModal
        open={formOpen}
        course={editing}
        onClose={() => setFormOpen(false)}
        onSaved={(saved, created) => {
          setFormOpen(false)
          toast(created ? `Mata kuliah ${saved.name} ditambahkan.` : `Mata kuliah ${saved.name} diperbarui.`)
          reload()
        }}
      />
      <CourseImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(created) => {
          if (created > 0) toast(`${created} mata kuliah berhasil di-import.`)
          reload()
        }}
      />
      {deleting && (
        <ConfirmDialog
          open
          title={`Hapus mata kuliah ${deleting.name}?`}
          description={`${deleting.code} · ${deleting.name}`}
          consequences={[
            "Data pengampu, kelas, dan peserta kelas mata kuliah ini ikut terhapus.",
            "Mata kuliah yang sudah memiliki materi atau soal tidak dapat dihapus.",
          ]}
          requirePhrase
          confirmLabel="Hapus mata kuliah"
          onConfirm={async () => {
            await adminApi.deleteCourse(deleting.id)
            toast(`Mata kuliah ${deleting.name} dihapus.`)
            reload()
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      <BulkDeleteDialog
        items={bulk}
        noun="mata kuliah"
        nameOf={(course) => `${course.code} · ${course.name}`}
        consequences={[
          "Data pengampu, kelas, dan peserta kelas mata kuliah terpilih ikut terhapus.",
          "Mata kuliah yang masih memiliki data tidak dihapus dan akan dilaporkan.",
        ]}
        requirePhrase
        run={(courses, progress) =>
          deleteEach(
            courses,
            (course) => course.name,
            (course) => adminApi.deleteCourse(course.id),
            progress,
          )
        }
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          if (outcome.deleted > 0) toast(`${outcome.deleted} mata kuliah dihapus.`)
          selection.clear()
          reload()
        }}
      />
    </Page>
  )
}
