import { Link } from "react-router"
import { ClipboardList } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { examsApi } from "@/features/exams/api"
import ExamStatusBadge from "@/features/exams/ExamStatusBadge"
import { EXAM_TYPE_LABELS, examStatus, formatSchedule } from "@/features/exams/exams"
import Pagination, { usePaged } from "@/shared/Pagination"

export default function ClassExamsPanel({ classId, courseId }: { classId: string; courseId: string }) {
  const now = useNow()
  const { data, error, loading, reload } = useAsync(() => examsApi.forClass(classId), [classId])
  const pager = usePaged(data ?? [])

  return (
    <Panel>
      <PanelToolbar>
        <h2 className="type-section-title text-fg">Ujian</h2>
      </PanelToolbar>
      {loading && !data ? (
        <LoadingRows rows={2} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.length ? (
        <EmptyState
          icon={ClipboardList}
          title="Belum ada ujian"
          description="Buat ujian dari menu Ujian di mata kuliah ini."
        />
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Ujian</Th>
                <Th>Status</Th>
                <Th>Jenis</Th>
                <Th>Jadwal</Th>
              </tr>
            </thead>
            <tbody>
              {pager.items.map((exam) => (
                <Tr key={exam.id}>
                  <Td className="max-w-80">
                    <Link
                      to={`/courses/${courseId}/exams/${exam.id}`}
                      className="line-clamp-2 type-label text-fg hover:text-primary-700 hover:underline"
                    >
                      {exam.title}
                    </Link>
                  </Td>
                  <Td>
                    <ExamStatusBadge status={examStatus(exam, now)} />
                  </Td>
                  <Td>{EXAM_TYPE_LABELS[exam.exam_type]}</Td>
                  <Td className="tabular-nums">{formatSchedule(exam)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination {...pager.props} />
        </>
      )}
    </Panel>
  )
}
