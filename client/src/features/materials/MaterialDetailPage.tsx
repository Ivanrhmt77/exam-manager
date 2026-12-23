import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router"
import { Download, ListRestart, Loader2, Pencil, RotateCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { DetailList, Page } from "@/shared/Layout"
import { ActionMenu } from "@/shared/RowActions"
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

function StatusMessage({ material, justProcessed }: { material: Material; justProcessed: boolean }) {
  if (material.status === "failed") {
    return (
      <Alert variant="error">
        <p className="type-label">Pemrosesan gagal</p>
        <p className="mt-0.5">{material.error_message ?? "Terjadi kesalahan saat memproses materi."}</p>
      </Alert>
    )
  }
  if (isProcessing(material.status)) {
    return <Alert variant="info">Materi sedang diproses. Halaman ini akan diperbarui otomatis.</Alert>
  }
  if (material.warning) {
    return (
      <Alert variant="warning">
        <p className="type-label">Materi siap dengan peringatan</p>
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
    () => (ready ? Promise.all([materialsApi.topics(materialId), topicsApi.list(course.id)]) : Promise.resolve(null)),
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
      toast("File materi gagal di-download. Coba lagi.", "error")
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
    <Page>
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
              breadcrumbs={[{ label: "Materi", to: `/courses/${course.id}/materials` }]}
              title={material.title}
              meta={<MaterialStatusBadge status={material.status} />}
              actions={
                <>
                  <Button variant="outline" onClick={download} disabled={downloading}>
                    {downloading ? (
                      <Loader2 className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Download aria-hidden="true" />
                    )}
                    Download
                  </Button>
                  <Button variant="outline" onClick={() => setEditing(material)}>
                    <Pencil aria-hidden="true" />
                    Edit
                  </Button>
                  <ActionMenu
                    label="Aksi lain untuk materi"
                    triggerLabel="Lainnya"
                    actions={[
                      {
                        label: "Atur ulang topik",
                        icon: ListRestart,
                        disabled: processing || (ready && !parts),
                        onSelect: () => setReorganizing(true),
                      },
                      {
                        label: reprocessing ? "Memproses ulang…" : "Proses ulang",
                        icon: RotateCw,
                        disabled: processing || reprocessing,
                        onSelect: reprocess,
                      },
                      {
                        label: "Hapus materi",
                        icon: Trash2,
                        danger: true,
                        disabled: processing,
                        onSelect: () => setDeleteOpen(true),
                      },
                    ]}
                  />
                </>
              }
            />
            <StatusMessage material={material} justProcessed={watchedId === material.id} />
            <Panel className="p-5">
              <DetailList
                items={[
                  { label: "Nama file", value: material.original_filename },
                  {
                    label: "Format dan ukuran",
                    value: (
                      <>
                        <span className="uppercase">{material.file_type}</span> ·{" "}
                        {formatFileSize(material.file_size_bytes)}
                      </>
                    ),
                  },
                  {
                    label: "Pembagian topik",
                    value: material.segmentation_mode
                      ? SEGMENTATION_MODE_LABELS[material.segmentation_mode]
                      : material.manual_topics
                        ? "Manual (daftar topik dosen)"
                        : "Otomatis",
                  },
                  { label: "Waktu upload", value: formatDateTime(material.created_at) },
                  {
                    label: "Selesai diproses",
                    value: material.processed_at ? formatDateTime(material.processed_at) : "—",
                  },
                  ...(material.description ? [{ label: "Deskripsi", value: material.description, wide: true }] : []),
                ]}
              />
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
              questionCount={partQuestionCount(
                topics ?? [],
                (parts ?? []).map((part) => part.topic.id),
              )}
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
        title={`Hapus materi ${material?.title ?? ""}?`}
        description="Materi yang sedang dipakai generasi soal tidak dapat dihapus."
        consequences={[
          "File asli dan potongan teks materi ikut terhapus.",
          "Topiknya tetap ada; hapus di halaman Topik bila tidak diperlukan.",
          linkedQuestions.data
            ? `${linkedQuestions.data} soal di bank soal yang berasal dari materi ini tetap ada dengan tanda "materi dihapus".`
            : 'Soal di bank soal yang berasal dari materi ini tetap ada dengan tanda "materi dihapus".',
        ]}
        requirePhrase
        confirmLabel="Hapus materi"
        onConfirm={remove}
        onClose={() => setDeleteOpen(false)}
      />
    </Page>
  )
}
