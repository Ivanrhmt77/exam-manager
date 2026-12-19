import { useEffect, useState, type ReactNode } from "react"
import { useNavigate, useParams } from "react-router"
import { Download, ListRestart, Loader2, Pencil, RotateCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import BackLink from "@/shared/BackLink"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { materialsApi } from "@/features/materials/api"
import EditMaterialModal from "@/features/materials/EditMaterialModal"
import MaterialPreview from "@/features/materials/MaterialPreview"
import MaterialTopics from "@/features/materials/MaterialTopics"
import MaterialStatusBadge from "@/features/materials/MaterialStatusBadge"
import ReorganizeTopicsModal from "@/features/materials/ReorganizeTopicsModal"
import { questionsApi } from "@/features/questions/api"
import { topicsApi } from "@/features/topics/api"
import { partQuestionCount } from "@/features/topics/topics"
import {
  SEGMENTATION_MODE_LABELS,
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

function StatusMessage({ material, justProcessed }: { material: Material; justProcessed: boolean }) {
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
  if (material.warning) {
    return (
      <Alert variant="warning">
        <p className="type-label-md">Materi siap dengan peringatan</p>
        <p className="mt-0.5">{material.warning}</p>
      </Alert>
    )
  }
  if (!justProcessed) return null
  return <Alert variant="success">Materi berhasil diproses menjadi topik.</Alert>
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
  const [reorganizing, setReorganizing] = useState(false)
  const material = data
  const processing = material ? isProcessing(material.status) : false
  const ready = material?.status === "ready"
  const [watchedId, setWatchedId] = useState<string | null>(null)

  useEffect(() => {
    if (processing) setWatchedId(materialId)
  }, [processing, materialId])
  const structure = useAsync(
    () =>
      ready
        ? Promise.all([materialsApi.topics(materialId), topicsApi.list(course.id)])
        : Promise.resolve(null),
    [materialId, course.id, ready, material?.processed_at],
  )
  const [parts, topics] = structure.data ?? [null, null]
  const linkedQuestions = useAsync(
    () =>
      deleteOpen
        ? questionsApi.list(course.id, { material_id: materialId, page_size: 1 }).then((page) => page.total)
        : Promise.resolve(0),
    [deleteOpen, materialId, course.id],
  )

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
      <BackLink to={`/courses/${course.id}/materials`}>Kembali ke daftar materi</BackLink>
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
                  <Button variant="outline" onClick={() => setReorganizing(true)} disabled={processing || (ready && !parts)}>
                    <ListRestart aria-hidden="true" />
                    Atur ulang topik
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
            <StatusMessage material={material} justProcessed={watchedId === material.id} />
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
                <Info label="Pembagian topik">
                  {material.segmentation_mode
                    ? SEGMENTATION_MODE_LABELS[material.segmentation_mode]
                    : material.manual_topics
                      ? "Manual (daftar topik dosen)"
                      : "Otomatis"}
                </Info>
                <Info label="Selesai diproses">{material.processed_at ? formatDateTime(material.processed_at) : "—"}</Info>
                <Info label="Deskripsi">{material.description ?? "—"}</Info>
              </dl>
            </Panel>
            <MaterialTopics
              material={material}
              courseId={course.id}
              parts={parts}
              topics={topics ?? []}
              error={structure.error}
              loading={structure.loading}
              onRetry={structure.reload}
              onChanged={structure.reload}
            />
            <MaterialPreview material={material} />
            <ReorganizeTopicsModal
              open={reorganizing}
              material={material}
              parts={parts ?? []}
              questionCount={partQuestionCount(topics ?? [], (parts ?? []).map((part) => part.topic.id))}
              onClose={() => setReorganizing(false)}
              onDone={() => {
                setReorganizing(false)
                toast("Topik materi sedang diatur ulang.")
                reload()
              }}
            />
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
            Materi <strong>{material?.title}</strong>, file aslinya, serta chunk-nya akan dihapus permanen. Topiknya
            tetap ada dan dapat dihapus di halaman Topik.
            {Boolean(linkedQuestions.data) &&
              ` ${linkedQuestions.data} soal di bank soal yang memakai materi ini tetap ada dan diberi tanda "materi dihapus".`}{" "}
            Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  )
}
