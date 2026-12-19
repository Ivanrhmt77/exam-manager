import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { FileText, ListChecks, Trash2, TriangleAlert, Upload } from "lucide-react"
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
  const [deleting, setDeleting] = useState<Material[] | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const materials = data ?? []
  const selectable = materials.filter((material) => !isProcessing(material.status))
  const picked = selectable.filter((material) => selected.has(material.id))
  const allSelected = selectable.length > 0 && picked.length === selectable.length

  usePolling(materials.some((material) => isProcessing(material.status)), reload)

  const uploaded = (material: Material) => {
    setUploadOpen(false)
    toast("Materi diunggah dan sedang diproses.")
    navigate(`/courses/${course.id}/materials/${material.id}`)
  }

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const stopSelecting = () => {
    setSelecting(false)
    setSelected(new Set())
  }

  const remove = async () => {
    if (!deleting) return
    const result = await materialsApi.bulkRemove(
      course.id,
      deleting.map((material) => material.id),
    )
    toast(deleting.length === 1 ? "Materi dihapus." : `${result.deleted} materi dihapus.`)
    stopSelecting()
    reload()
  }

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Materi"
        description={`${course.code} · ${course.name}`}
        actions={
          <>
            {materials.length > 0 && !selecting && (
              <Button variant="outline" onClick={() => setSelecting(true)}>
                <ListChecks aria-hidden="true" />
                Pilih
              </Button>
            )}
            <Button onClick={() => setUploadOpen(true)}>
              <Upload aria-hidden="true" />
              Unggah materi
            </Button>
          </>
        }
      />
      {selecting && materials.length > 0 && (
        <Panel className="flex min-h-14 flex-wrap items-center gap-3 px-5 py-2.5">
          <label className="flex cursor-pointer items-center gap-3 type-label-lg text-neutral-700">
            <input
              type="checkbox"
              className="size-4 accent-primary-600"
              checked={allSelected}
              disabled={selectable.length === 0}
              onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map((material) => material.id)))}
            />
            Pilih semua
          </label>
          <span className="type-body-sm text-neutral-500">{picked.length} dipilih</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setDeleting(picked)}
              disabled={picked.length === 0}
              className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
            >
              <Trash2 aria-hidden="true" />
              Hapus terpilih ({picked.length})
            </Button>
            <Button variant="outline" onClick={stopSelecting}>
              Batal
            </Button>
          </div>
        </Panel>
      )}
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
                {selecting && <Th className="w-10" aria-label="Pilih" />}
                <Th>Judul</Th>
                <Th>File</Th>
                <Th>Status</Th>
                <Th>Diunggah</Th>
                {!selecting && <Th className="text-right">Aksi</Th>}
              </tr>
            </thead>
            <tbody>
              {materials.map((material) => {
                const busy = isProcessing(material.status)
                return (
                  <Tr key={material.id}>
                    {selecting && (
                      <Td>
                        <input
                          type="checkbox"
                          className="size-4 accent-primary-600"
                          checked={selected.has(material.id) && !busy}
                          disabled={busy}
                          onChange={() => toggle(material.id)}
                          aria-label={`Pilih ${material.title}`}
                          title={busy ? "Tunggu hingga pemrosesan selesai" : undefined}
                        />
                      </Td>
                    )}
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
                    <Td className="tabular-nums">{formatDateTime(material.created_at)}</Td>
                    {!selecting && (
                      <Td className="text-right">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleting([material])}
                          disabled={busy}
                          aria-label={`Hapus ${material.title}`}
                          title={busy ? "Tunggu hingga pemrosesan selesai" : "Hapus"}
                        >
                          <Trash2 className="text-danger-600" aria-hidden="true" />
                        </Button>
                      </Td>
                    )}
                  </Tr>
                )
              })}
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
        title={deleting && deleting.length > 1 ? `Hapus ${deleting.length} materi` : "Hapus materi"}
        description={
          <>
            {deleting && deleting.length === 1 ? (
              <>
                Materi <strong>{deleting[0].title}</strong>, file aslinya,
              </>
            ) : (
              <>{deleting?.length} materi beserta file aslinya</>
            )}{" "}
            serta chunk-nya akan dihapus permanen. Topiknya tetap ada dan dapat dihapus di halaman Topik. Soal di bank soal
            yang memakai materi ini tetap ada dan diberi tanda "materi dihapus". Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
