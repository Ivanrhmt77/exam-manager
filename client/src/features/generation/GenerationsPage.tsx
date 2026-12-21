import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { Sparkles, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { useToast } from "@/shared/Toast"
import { Panel, Table, Td, Th, Tr } from "@/shared/Table"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { generationApi } from "@/features/generation/api"
import GenerateModal from "@/features/generation/GenerateModal"
import GenerationStatusBadge from "@/features/generation/GenerationStatusBadge"
import {
  durationSeconds,
  formatDuration,
  isRunning,
  pendingCount,
  materialName,
  topicNames,
  type Generation,
} from "@/features/generation/generation"
import { formatDateTime, usePolling } from "@/features/materials/materials"
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from "@/features/questions/questions"

export default function GenerationsPage() {
  const course = useCourse()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useAsync(() => generationApi.list(course.id), [course.id])
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<Generation | null>(null)
  const toast = useToast()
  const generations = data ?? []

  usePolling(
    generations.some((generation) => isRunning(generation.status)),
    reload,
  )

  const created = (generation: Generation) => {
    setFormOpen(false)
    navigate(`/courses/${course.id}/generations/${generation.id}`)
  }

  const remove = async () => {
    if (!deleting) return
    await generationApi.remove(deleting.id)
    setDeleting(null)
    toast("Riwayat generasi dihapus.")
    reload()
  }

  const createButton = (
    <Button onClick={() => setFormOpen(true)}>
      <Sparkles aria-hidden="true" />
      Buat soal dengan AI
    </Button>
  )

  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Generasi Soal" description={`${course.code} · ${course.name}`} actions={createButton} />
      <Panel>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : generations.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="Belum ada generasi soal"
            description="Pilih topik, tipe soal, dan jumlah soal. AI membuat kandidat soal dari materi, lalu Anda memeriksa dan memilih yang masuk ke bank soal."
            action={createButton}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Waktu</Th>
                <Th>Materi dan topik</Th>
                <Th>Tipe · Kesulitan</Th>
                <Th className="text-right">Diminta</Th>
                <Th>Status</Th>
                <Th>Review</Th>
                <Th>Durasi</Th>
                <Th className="w-12">
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {generations.map((generation) => {
                const waiting = pendingCount(generation)
                return (
                  <Tr key={generation.id}>
                    <Td className="tabular-nums">
                      <Link
                        to={`/courses/${course.id}/generations/${generation.id}`}
                        className="type-label-lg hover:text-primary-700 text-neutral-900 hover:underline"
                      >
                        {formatDateTime(generation.created_at)}
                      </Link>
                    </Td>
                    <Td className="max-w-64">
                      <span className="line-clamp-1">{materialName(generation)}</span>
                      <span className="type-body-sm line-clamp-2 text-neutral-500">{topicNames(generation)}</span>
                    </Td>
                    <Td>
                      {QUESTION_TYPE_LABELS[generation.question_type]} · {DIFFICULTY_LABELS[generation.difficulty]}
                    </Td>
                    <Td className="text-right tabular-nums">{generation.question_count}</Td>
                    <Td>
                      <GenerationStatusBadge generation={generation} />
                    </Td>
                    <Td className="tabular-nums">
                      {generation.candidate_count === 0 ? (
                        <span className="text-neutral-400">-</span>
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          {generation.accepted_count}/{generation.candidate_count} diterima
                          {waiting > 0 && <Badge tone="warning">{waiting} menunggu</Badge>}
                        </span>
                      )}
                    </Td>
                    <Td className="tabular-nums">{formatDuration(durationSeconds(generation))}</Td>
                    <Td>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setDeleting(generation)}
                        disabled={isRunning(generation.status)}
                        aria-label={`Hapus riwayat generasi ${formatDateTime(generation.created_at)}`}
                        title={isRunning(generation.status) ? "Tunggu hingga generasi selesai" : "Hapus"}
                      >
                        <Trash2 className="text-danger-600" aria-hidden="true" />
                      </Button>
                    </Td>
                  </Tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Panel>
      <ConfirmDialog
        open={deleting !== null}
        title="Hapus riwayat generasi"
        description="Riwayat generasi ini beserta soal yang belum diterima atau ditolak akan dihapus permanen. Soal yang sudah diterima tetap ada di bank soal. Data ini juga tidak lagi ikut dalam ekspor evaluasi. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
      <GenerateModal open={formOpen} courseId={course.id} onClose={() => setFormOpen(false)} onCreated={created} />
    </div>
  )
}
