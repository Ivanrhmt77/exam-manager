import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { FileText, Trash2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { materialsApi } from "@/features/materials/api"
import MaterialStatusBadge from "@/features/materials/MaterialStatusBadge"
import UploadMaterialModal from "@/features/materials/UploadMaterialModal"
import { formatDateTime, formatFileSize, isProcessing, usePolling, type Material } from "@/features/materials/materials"

export default function MaterialsPage() {
  const course = useCourse()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => materialsApi.list(course.id), [course.id])
  const [uploadOpen, setUploadOpen] = useState(false)
  const [deleting, setDeleting] = useState<Material | null>(null)
  const materials = data ?? []

  usePolling(materials.some((material) => isProcessing(material.status)), reload)

  const uploaded = (material: Material) => {
    setUploadOpen(false)
    toast("Materi diunggah dan sedang diproses.")
    navigate(`/courses/${course.id}/materials/${material.id}`)
  }

  const remove = async () => {
    if (!deleting) return
    await materialsApi.remove(deleting.id)
    toast("Materi dihapus.")
    reload()
  }

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Materi"
        description={`${course.code} · ${course.name}`}
        actions={
          <Button onClick={() => setUploadOpen(true)}>
            <Upload aria-hidden="true" />
            Unggah materi
          </Button>
        }
      />
      <Panel>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : materials.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada materi"
            description="Unggah materi kuliah (PDF, DOCX, PPTX, atau TXT) untuk mulai menyusun topik dan soal."
            action={
              <Button onClick={() => setUploadOpen(true)}>
                <Upload aria-hidden="true" />
                Unggah materi
              </Button>
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Judul</Th>
                <Th>File</Th>
                <Th>Status</Th>
                <Th>Diunggah</Th>
                <Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody>
              {materials.map((material) => (
                <Tr key={material.id}>
                  <Td>
                    <Link
                      to={`/courses/${course.id}/materials/${material.id}`}
                      className="type-label-lg text-neutral-900 hover:text-primary-700 hover:underline"
                    >
                      {material.title}
                    </Link>
                  </Td>
                  <Td>
                    <span className="uppercase">{material.file_type}</span> · {formatFileSize(material.file_size_bytes)}
                  </Td>
                  <Td>
                    <MaterialStatusBadge status={material.status} />
                  </Td>
                  <Td className="tabular-nums">{formatDateTime(material.created_at)}</Td>
                  <Td className="text-right">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDeleting(material)}
                      disabled={isProcessing(material.status)}
                      aria-label={`Hapus ${material.title}`}
                      title={isProcessing(material.status) ? "Tunggu hingga pemrosesan selesai" : "Hapus"}
                    >
                      <Trash2 className="text-danger-600" aria-hidden="true" />
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
      <UploadMaterialModal
        open={uploadOpen}
        courseId={course.id}
        onClose={() => setUploadOpen(false)}
        onUploaded={uploaded}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="Hapus materi"
        description={
          <>
            Materi <strong>{deleting?.title}</strong> dan file aslinya akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
