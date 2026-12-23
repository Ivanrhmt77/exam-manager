import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { FileText, Trash2, TriangleAlert, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import RowActions from "@/shared/RowActions"
import { BulkDeleteDialog, SelectAllCell, SelectCell, SelectionControls, useSelection } from "@/shared/selection"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { materialsApi } from "@/features/materials/api"
import MaterialStatusBadge from "@/features/materials/MaterialStatusBadge"
import UploadMaterialModal from "@/features/materials/UploadMaterialModal"
import { formatDateTime, formatFileSize, isProcessing, usePolling, type Material } from "@/features/materials/materials"
import Pagination, { usePaged } from "@/shared/Pagination"

const CONSEQUENCES = [
  "File asli dan potongan teks materi ikut terhapus.",
  "Topiknya tetap ada; hapus di halaman Topik bila tidak diperlukan.",
  'Soal di bank soal yang berasal dari materi ini tetap ada dengan tanda "materi dihapus".',
]

const notProcessing = (material: Material) => !isProcessing(material.status)

export default function MaterialsPage() {
  const course = useCourse()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => materialsApi.list(course.id), [course.id])
  const [uploadOpen, setUploadOpen] = useState(false)
  const [deleting, setDeleting] = useState<Material | null>(null)
  const [bulk, setBulk] = useState<Material[] | null>(null)
  const materials = data ?? []
  const selection = useSelection(materials, notProcessing)
  const pager = usePaged(materials)

  usePolling(
    materials.some((material) => isProcessing(material.status)),
    reload,
  )

  const uploaded = (material: Material) => {
    setUploadOpen(false)
    toast("Materi berhasil di-upload dan sedang diproses.")
    navigate(`/courses/${course.id}/materials/${material.id}`)
  }

  const uploadButton = (
    <Button onClick={() => setUploadOpen(true)}>
      <Upload aria-hidden="true" />
      Upload materi
    </Button>
  )

  return (
    <Page>
      <PageHeader title="Materi" actions={uploadButton} />
      <Panel>
        <PanelToolbar>
          <span className="type-label text-fg-secondary tabular-nums">
            {data ? `${materials.length} materi` : "Memuat…"}
          </span>
          <div className="ml-auto">
            <SelectionControls selection={selection} onDelete={() => setBulk(selection.selected)} />
          </div>
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : materials.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada materi"
            description="Upload materi kuliah (PDF, DOCX, PPTX, atau TXT) untuk mulai menyusun topik dan soal."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={selection} label="Pilih semua materi" />
                  <Th>Judul</Th>
                  <Th>File</Th>
                  <Th>Status</Th>
                  <Th>Waktu upload</Th>
                  <Th>
                    <span className="sr-only">Aksi</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {pager.items.map((material) => {
                  const busy = isProcessing(material.status)
                  return (
                    <Tr key={material.id} selected={selection.isSelected(material.id)}>
                      <SelectCell selection={selection} item={material} label={`Pilih ${material.title}`} />
                      <Td>
                        <Link
                          to={`/courses/${course.id}/materials/${material.id}`}
                          className="type-label text-fg hover:text-primary-700 hover:underline"
                        >
                          {material.title}
                        </Link>
                      </Td>
                      <Td className="text-fg-muted">
                        <span className="uppercase">{material.file_type}</span> ·{" "}
                        {formatFileSize(material.file_size_bytes)}
                      </Td>
                      <Td>
                        <span className="inline-flex items-center gap-1.5">
                          <MaterialStatusBadge status={material.status} />
                          {material.status === "ready" && material.warning && (
                            <span title={material.warning} className="inline-flex text-warning-600">
                              <TriangleAlert className="size-4" aria-hidden="true" />
                              <span className="sr-only">Peringatan: {material.warning}</span>
                            </span>
                          )}
                        </span>
                      </Td>
                      <Td className="text-fg-muted tabular-nums">{formatDateTime(material.created_at)}</Td>
                      <Td>
                        <RowActions
                          name={material.title}
                          actions={[
                            {
                              label: "Hapus materi",
                              icon: Trash2,
                              danger: true,
                              disabled: busy,
                              onSelect: () => setDeleting(material),
                            },
                          ]}
                        />
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </Table>
            <Pagination {...pager.props} />
          </>
        )}
      </Panel>
      <UploadMaterialModal
        open={uploadOpen}
        courseId={course.id}
        onClose={() => setUploadOpen(false)}
        onUploaded={uploaded}
      />
      {deleting && (
        <ConfirmDialog
          open
          title={`Hapus materi ${deleting.title}?`}
          description="Materi yang sedang dipakai generasi soal tidak dapat dihapus."
          consequences={CONSEQUENCES}
          requirePhrase
          confirmLabel="Hapus materi"
          onConfirm={async () => {
            await materialsApi.bulkRemove(course.id, [deleting.id])
            toast("Materi dihapus.")
            selection.clear()
            reload()
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      <BulkDeleteDialog
        items={bulk}
        noun="materi"
        nameOf={(material) => material.title}
        consequences={CONSEQUENCES}
        requirePhrase
        run={async (items, progress) => {
          const result = await materialsApi.bulkRemove(
            course.id,
            items.map((material) => material.id),
          )
          progress(items.length)
          return { deleted: result.deleted, failed: [] }
        }}
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          toast(`${outcome.deleted} materi dihapus.`)
          selection.clear()
          reload()
        }}
      />
    </Page>
  )
}
