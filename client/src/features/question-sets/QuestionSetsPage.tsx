import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { Layers, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { formatDateTime } from "@/features/materials/materials"
import { questionSetsApi } from "@/features/question-sets/api"
import QuestionSetFormModal from "@/features/question-sets/QuestionSetFormModal"
import { formatPoints, type QuestionSet, type QuestionSetSummary } from "@/features/question-sets/questionSets"

export default function QuestionSetsPage() {
  const course = useCourse()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => questionSetsApi.list(course.id), [course.id])
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<QuestionSetSummary | null>(null)
  const sets = data ?? []

  const created = (questionSet: QuestionSet) => {
    setFormOpen(false)
    navigate(`/courses/${course.id}/question-sets/${questionSet.id}`)
  }

  const remove = async () => {
    if (!deleting) return
    await questionSetsApi.remove(deleting.id)
    setDeleting(null)
    toast("Paket soal dihapus.")
    reload()
  }

  const createButton = (
    <Button onClick={() => setFormOpen(true)}>
      <Plus aria-hidden="true" />
      Buat paket soal
    </Button>
  )

  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Paket Soal" description={`${course.code} · ${course.name}`} actions={createButton} />
      <Panel>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : sets.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Belum ada paket soal"
            description="Susun paket dari bank soal secara manual atau otomatis. Paket dapat dipakai berulang untuk ujian; tanggal, kelas, dan info ujian diisi saat paket dipakai."
            action={createButton}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Judul</Th>
                <Th className="text-right">Soal</Th>
                <Th className="text-right">Total bobot</Th>
                <Th className="text-right">Dipakai ujian</Th>
                <Th>Diperbarui</Th>
                <Th className="w-12">
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {sets.map((questionSet) => (
                <Tr key={questionSet.id}>
                  <Td className="max-w-80">
                    <Link
                      to={`/courses/${course.id}/question-sets/${questionSet.id}`}
                      className="line-clamp-1 type-label-lg text-neutral-900 hover:text-primary-700 hover:underline"
                    >
                      {questionSet.title}
                    </Link>
                    {questionSet.description && (
                      <p className="line-clamp-1 type-body-sm text-neutral-500">{questionSet.description}</p>
                    )}
                  </Td>
                  <Td className="text-right tabular-nums">{questionSet.question_count}</Td>
                  <Td className="text-right tabular-nums">{formatPoints(questionSet.total_points)}</Td>
                  <Td className="text-right tabular-nums">{questionSet.exam_count}×</Td>
                  <Td className="tabular-nums">{formatDateTime(questionSet.updated_at)}</Td>
                  <Td>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setDeleting(questionSet)}
                      aria-label={`Hapus ${questionSet.title}`}
                      title="Hapus"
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
      <ConfirmDialog
        open={deleting !== null}
        title="Hapus paket soal"
        description={`Paket "${deleting?.title ?? ""}" akan dihapus permanen. Soal di bank soal tidak ikut terhapus, dan ujian yang sudah dibuat dari paket ini tetap ada beserta salinan soalnya. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
      <QuestionSetFormModal
        open={formOpen}
        courseId={course.id}
        questionSet={null}
        onClose={() => setFormOpen(false)}
        onSaved={created}
      />
    </div>
  )
}
