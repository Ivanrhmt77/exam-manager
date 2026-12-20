import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { ClipboardList, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { formatPeriod } from "@/shared/academic"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { examsApi } from "@/features/exams/api"
import ExamFormModal from "@/features/exams/ExamFormModal"
import ExamStatusBadge from "@/features/exams/ExamStatusBadge"
import { EXAM_TYPE_LABELS, examStatus, formatSchedule, type Exam, type ExamSummary } from "@/features/exams/exams"
import { formatPoints } from "@/features/question-sets/questionSets"

export default function ExamsPage() {
  const course = useCourse()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => examsApi.list(course.id), [course.id])
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<ExamSummary | null>(null)
  const exams = data ?? []
  const now = useNow()

  const created = (exam: Exam) => {
    setFormOpen(false)
    navigate(`/courses/${course.id}/exams/${exam.id}`)
  }

  const remove = async () => {
    if (!deleting) return
    await examsApi.remove(deleting.id)
    setDeleting(null)
    toast("Ujian dihapus.")
    reload()
  }

  const createButton = (
    <Button onClick={() => setFormOpen(true)}>
      <Plus aria-hidden="true" />
      Buat ujian
    </Button>
  )

  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Ujian" description={`${course.code} · ${course.name}`} actions={createButton} />
      <Panel>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : exams.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Belum ada ujian"
            description="Ujian dibuat dari paket soal: pilih kelas peserta, isi jenis, jadwal, dan sifat, lalu unduh naskah atau terbitkan untuk dikerjakan online. Satu paket soal dapat dipakai untuk banyak ujian."
            action={createButton}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Judul</Th>
                <Th>Status</Th>
                <Th>Jenis</Th>
                <Th>Periode</Th>
                <Th>Jadwal</Th>
                <Th>Paket soal</Th>
                <Th className="text-right">Soal</Th>
                <Th className="text-right">Total bobot</Th>
                <Th>Kelas</Th>
                <Th className="w-12">
                  <span className="sr-only">Aksi</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {exams.map((exam) => (
                <Tr key={exam.id}>
                  <Td className="max-w-72">
                    <Link
                      to={`/courses/${course.id}/exams/${exam.id}`}
                      className="line-clamp-2 type-label-lg text-neutral-900 hover:text-primary-700 hover:underline"
                    >
                      {exam.title}
                    </Link>
                  </Td>
                  <Td>
                    <ExamStatusBadge status={examStatus(exam, now)} />
                  </Td>
                  <Td>{EXAM_TYPE_LABELS[exam.exam_type]}</Td>
                  <Td>{formatPeriod(exam.academic_year, exam.term)}</Td>
                  <Td className="tabular-nums">{formatSchedule(exam)}</Td>
                  <Td className="max-w-48">
                    {exam.question_set ? (
                      <Link
                        to={`/courses/${course.id}/question-sets/${exam.question_set.id}`}
                        className="line-clamp-1 hover:text-primary-700 hover:underline"
                      >
                        {exam.question_set.title}
                      </Link>
                    ) : (
                      <span className="text-neutral-400">-</span>
                    )}
                  </Td>
                  <Td className="text-right tabular-nums">{exam.question_count}</Td>
                  <Td className="text-right tabular-nums">{formatPoints(exam.total_points)}</Td>
                  <Td className="max-w-48">
                    {exam.classes.length ? (
                      <span className="line-clamp-2">{exam.classes.map((cls) => cls.name).join(", ")}</span>
                    ) : (
                      <span className="text-neutral-400">-</span>
                    )}
                  </Td>
                  <Td>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={exam.attempt_count > 0}
                      onClick={() => setDeleting(exam)}
                      aria-label={`Hapus ${exam.title}`}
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
        title="Hapus ujian"
        description={`Ujian "${deleting?.title ?? ""}" beserta salinan soal dan kelas pesertanya akan dihapus permanen. Paket soal dan bank soal tidak ikut terhapus. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
      <ExamFormModal open={formOpen} courseId={course.id} exam={null} onClose={() => setFormOpen(false)} onSaved={created} />
    </div>
  )
}
