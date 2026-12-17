import { useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { ArrowLeft, Download, Loader2, Pencil, RotateCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { materialsApi } from "@/features/materials/api"
import EditMaterialModal from "@/features/materials/EditMaterialModal"
import MaterialPreview from "@/features/materials/MaterialPreview"
import MaterialStatusBadge from "@/features/materials/MaterialStatusBadge"
import {
  formatDateTime,
  formatFileSize,
  isProcessing,
  saveBlob,
  usePolling,
  type Material,
} from "@/features/materials/materials"

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="type-label-md text-neutral-500">{label}</dt>
      <dd className="mt-1 type-body-md break-words text-neutral-900">{children}</dd>
    </div>
  )
}

function StatusMessage({ material }: { material: Material }) {
  if (material.status === "failed") {
    return (
      <Alert variant="error">
        <p className="type-label-md">Pemrosesan gagal</p>
        <p className="mt-0.5">{material.error_message ?? "Terjadi kesalahan saat memproses materi."}</p>
      </Alert>
    )
  }
  if (isProcessing(material.status)) {
    return <Alert variant="info">Materi sedang diproses. Halaman ini diperbarui otomatis.</Alert>
  }
  return <Alert variant="success">Teks materi berhasil diekstrak.</Alert>
}

export default function MaterialDetailPage() {
  const course = useCourse()
  const { materialId = "" } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => materialsApi.get(materialId), [materialId])
  const [editing, setEditing] = useState<Material | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [reprocessing, setReprocessing] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const material = data
  const processing = material ? isProcessing(material.status) : false

  usePolling(processing, reload)

  const reprocess = async () => {
    if (!material) return
    setReprocessing(true)
    try {
      await materialsApi.reprocess(material.id)
      toast("Materi diproses ulang.")
      reload()
    } catch (err) {
      toast(getApiErrorMessage(err), "error")
    } finally {
      setReprocessing(false)
    }
  }

  const download = async () => {
    if (!material) return
    setDownloading(true)
    try {
      saveBlob(await materialsApi.file(material.id), material.original_filename)
    } catch {
      toast("File materi gagal diunduh. Coba lagi.", "error")
    } finally {
      setDownloading(false)
    }
  }

  const remove = async () => {
    if (!material) return
    await materialsApi.remove(material.id)
    toast("Materi dihapus.")
    navigate(`/courses/${course.id}/materials`)
  }

  return (
    <div className="space-y-5 p-6">
      <Link
        to={`/courses/${course.id}/materials`}
        className="inline-flex items-center gap-1.5 type-label-lg text-neutral-500 hover:text-neutral-900"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Kembali ke daftar materi
      </Link>
      {error ? (
        <Panel>
          <ErrorState error={error} onRetry={reload} />
        </Panel>
      ) : loading && !material ? (
        <Panel>
          <LoadingRows rows={4} />
        </Panel>
      ) : (
        material && (
          <>
            <PageHeader
              title={material.title}
              description={`${course.code} · ${course.name}`}
              actions={
                <>
                  <Button variant="outline" onClick={download} disabled={downloading}>
                    {downloading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                    Unduh
                  </Button>
                  <Button variant="outline" onClick={() => setEditing(material)}>
                    <Pencil aria-hidden="true" />
                    Ubah
                  </Button>
                  <Button variant="outline" onClick={reprocess} disabled={processing || reprocessing}>
                    {reprocessing ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RotateCw aria-hidden="true" />}
                    Proses ulang
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setDeleteOpen(true)}
                    disabled={processing}
                    className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
                  >
                    <Trash2 aria-hidden="true" />
                    Hapus
                  </Button>
                </>
              }
            />
            <StatusMessage material={material} />
            <Panel className="p-5">
              <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <Info label="Status">
                  <MaterialStatusBadge status={material.status} />
                </Info>
                <Info label="Nama file">{material.original_filename}</Info>
                <Info label="Format dan ukuran">
                  <span className="uppercase">{material.file_type}</span> · {formatFileSize(material.file_size_bytes)}
                </Info>
                <Info label="Diunggah">{formatDateTime(material.created_at)}</Info>
                <Info label="Selesai diproses">{material.processed_at ? formatDateTime(material.processed_at) : "—"}</Info>
                <Info label="Deskripsi">{material.description ?? "—"}</Info>
              </dl>
            </Panel>
            <MaterialPreview material={material} />
          </>
        )
      )}
      <EditMaterialModal
        material={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          toast("Perubahan materi disimpan.")
          reload()
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        title="Hapus materi"
        description={
          <>
            Materi <strong>{material?.title}</strong> dan file aslinya akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  )
}
