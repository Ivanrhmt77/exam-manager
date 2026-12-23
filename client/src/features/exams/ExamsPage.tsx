import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { ClipboardList, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import RowActions from "@/shared/RowActions"
import {
  BulkDeleteDialog,
  SelectAllCell,
  SelectCell,
  SelectionControls,
  deleteEach,
  useSelection,
} from "@/shared/selection"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { formatPeriod } from "@/shared/academic"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { examsApi } from "@/features/exams/api"
import ExamFormModal from "@/features/exams/ExamFormModal"
import ExamStatusBadge from "@/features/exams/ExamStatusBadge"
import { EXAM_TYPE_LABELS, examStatus, formatSchedule, type Exam, type ExamSummary } from "@/features/exams/exams"
import { formatPoints } from "@/features/question-sets/questionSets"
import Pagination, { usePaged } from "@/shared/Pagination"

const CONSEQUENCES = [
  "Salinan soal dan daftar kelas peserta ujian ikut terhapus.",
  "Paket soal dan bank soal tidak ikut terhapus.",
]

const deletable = (exam: ExamSummary) => exam.attempt_count === 0

export default function ExamsPage() {
  const course = useCourse()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => examsApi.list(course.id), [course.id])
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<ExamSummary | null>(null)
  const [bulk, setBulk] = useState<ExamSummary[] | null>(null)
  const exams = data ?? []
  const selection = useSelection(exams, deletable)
  const pager = usePaged(exams)
  const now = useNow()
  const detailPath = (id: string) => `/courses/${course.id}/exams/${id}`

  const created = (exam: Exam) => {
    setFormOpen(false)
    navigate(detailPath(exam.id))
  }

  const createButton = (
    <Button onClick={() => setFormOpen(true)}>
      <Plus aria-hidden="true" />
      Buat ujian
    </Button>
  )

  return (
    <Page>
      <PageHeader
        title="Ujian"
        description="Ujian dibuat dari paket soal. Download naskahnya atau terbitkan untuk dikerjakan secara online."
        actions={createButton}
      />
      <Panel>
        <PanelToolbar>
          <span className="type-label text-fg-secondary tabular-nums">
            {data ? `${exams.length} ujian` : "Memuat…"}
          </span>
          <div className="ml-auto">
            <SelectionControls selection={selection} onDelete={() => setBulk(selection.selected)} />
          </div>
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : exams.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Belum ada ujian"
            description="Pilih paket soal, kelas peserta, dan jadwal ujian."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={selection} label="Pilih semua ujian yang dapat dihapus" />
                  <Th>Ujian</Th>
                  <Th>Status</Th>
                  <Th>Jadwal</Th>
                  <Th>Kelas</Th>
                  <Th>Soal</Th>
                  <Th>
                    <span className="sr-only">Aksi</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {pager.items.map((exam) => (
                  <Tr key={exam.id} selected={selection.isSelected(exam.id)}>
                    <SelectCell selection={selection} item={exam} label={`Pilih ${exam.title}`} />
                    <Td className="max-w-72">
                      <Link
                        to={detailPath(exam.id)}
                        className="line-clamp-2 type-label text-fg hover:text-primary-700 hover:underline"
                      >
                        {exam.title}
                      </Link>
                      <span className="type-caption text-fg-muted">
                        {EXAM_TYPE_LABELS[exam.exam_type]} · {formatPeriod(exam.academic_year, exam.term)}
                      </span>
                    </Td>
                    <Td>
                      <ExamStatusBadge status={examStatus(exam, now)} />
                    </Td>
                    <Td className="tabular-nums">{formatSchedule(exam)}</Td>
                    <Td className="max-w-48">
                      {exam.classes.length ? (
                        <span className="line-clamp-2">{exam.classes.map((cls) => cls.name).join(", ")}</span>
                      ) : (
                        <span className="text-fg-subtle">Belum ada</span>
                      )}
                    </Td>
                    <Td className="max-w-56">
                      <span className="tabular-nums">
                        {exam.question_count} soal · bobot {formatPoints(exam.total_points)}
                      </span>
                      {exam.question_set && (
                        <Link
                          to={`/courses/${course.id}/question-sets/${exam.question_set.id}`}
                          className="line-clamp-1 type-caption text-fg-muted hover:text-primary-700 hover:underline"
                        >
                          {exam.question_set.title}
                        </Link>
                      )}
                    </Td>
                    <Td>
                      <RowActions
                        name={exam.title}
                        actions={[
                          {
                            label: deletable(exam) ? "Hapus ujian" : "Tidak dapat dihapus (sudah dikerjakan)",
                            icon: Trash2,
                            danger: true,
                            disabled: !deletable(exam),
                            onSelect: () => setDeleting(exam),
                          },
                        ]}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination {...pager.props} />
          </>
        )}
      </Panel>
      {deleting && (
        <ConfirmDialog
          open
          title="Hapus ujian?"
          description={deleting.title}
          consequences={CONSEQUENCES}
          confirmLabel="Hapus ujian"
          onConfirm={async () => {
            await examsApi.remove(deleting.id)
            toast("Ujian dihapus.")
            selection.clear()
            reload()
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      <BulkDeleteDialog
        items={bulk}
        noun="ujian"
        nameOf={(exam) => exam.title}
        consequences={CONSEQUENCES}
        run={(items, progress) =>
          deleteEach(
            items,
            (exam) => exam.title,
            (exam) => examsApi.remove(exam.id),
            progress,
          )
        }
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          if (outcome.deleted > 0) toast(`${outcome.deleted} ujian dihapus.`)
          selection.clear()
          reload()
        }}
      />
      <ExamFormModal
        open={formOpen}
        courseId={course.id}
        exam={null}
        onClose={() => setFormOpen(false)}
        onSaved={created}
      />
    </Page>
  )
}
