import { useMemo, useState } from "react"
import { BookX, FileUp, Pencil, Plus, Trash2, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { matchesQuery, paginate } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import Pagination from "@/shared/Pagination"
import SearchInput from "@/shared/SearchInput"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { DELIVERY_LABELS, type Course } from "@/shared/academic"
import { adminApi } from "@/features/admin/api"
import CourseFormModal from "@/features/admin/CourseFormModal"
import { CourseImportModal } from "@/features/admin/EntityImportModals"
import CourseLecturersModal from "@/features/admin/CourseLecturersModal"

export default function CoursesPage() {
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(adminApi.courses, [])
  const [query, setQuery] = useState("")
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Course | null>(null)
  const [managing, setManaging] = useState<Course | null>(null)
  const [deleting, setDeleting] = useState<Course | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const filtered = useMemo(
    () =>
      (data ?? []).filter((course) =>
        matchesQuery(query, course.code, course.name, ...course.lecturers.map((lecturer) => lecturer.name)),
      ),
    [data, query],
  )
  const view = paginate(filtered, page)

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Mata Kuliah"
        description="Kelola mata kuliah dan dosen pengampunya."
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp aria-hidden="true" />
              Impor dari file
            </Button>
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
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
            placeholder="Cari kode, nama, atau dosen"
          />
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={BookX}
            title={data?.length ? "Tidak ada hasil" : "Belum ada mata kuliah"}
            description={data?.length ? "Ubah kata kunci pencarian." : "Tambahkan mata kuliah pertama."}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Kode</Th>
                  <Th>Nama</Th>
                  <Th>SKS</Th>
                  <Th>Kategori</Th>
                  <Th>Sifat</Th>
                  <Th>Dosen pengampu</Th>
                  <Th className="text-right">Aksi</Th>
                </tr>
              </thead>
              <tbody>
                {view.items.map((course) => (
                  <Tr key={course.id}>
                    <Td className="type-code text-neutral-900">{course.code}</Td>
                    <Td className="font-medium text-neutral-900">{course.name}</Td>
                    <Td className="tabular-nums">{course.credits}</Td>
                    <Td>
                      <Badge>{course.category}</Badge>
                    </Td>
                    <Td>{DELIVERY_LABELS[course.delivery_type]}</Td>
                    <Td>
                      {course.lecturers.length === 0 ? (
                        <span className="text-neutral-400">Belum ada</span>
                      ) : (
                        <span className="block max-w-64 truncate" title={course.lecturers.map((l) => l.name).join(", ")}>
                          {course.lecturers.map((l) => l.name).join(", ")}
                        </span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => setManaging(course)} aria-label={`Dosen pengampu ${course.name}`} title="Dosen pengampu">
                          <Users aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setEditing(course)
                            setFormOpen(true)
                          }}
                          aria-label={`Ubah ${course.name}`}
                          title="Ubah"
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleting(course)}
                          aria-label={`Hapus ${course.name}`}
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
      <CourseLecturersModal course={managing} onClose={() => setManaging(null)} onChanged={reload} />
      <CourseImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(created) => {
          if (created > 0) toast(`${created} mata kuliah diimpor.`)
          reload()
        }}
      />
      {deleting && (
        <ConfirmDialog
          open
          title="Hapus mata kuliah?"
          description={`${deleting.code} · ${deleting.name} beserta penugasan dosen, kelas, dan peserta kelasnya akan dihapus permanen.`}
          confirmLabel="Hapus"
          onConfirm={async () => {
            await adminApi.deleteCourse(deleting.id)
            toast(`Mata kuliah ${deleting.name} dihapus.`)
            reload()
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
