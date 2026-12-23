import { Link } from "react-router"
import { CalendarClock } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { examsApi } from "@/features/exams/api"
import ExamStatusBadge from "@/features/exams/ExamStatusBadge"
import { examStatus, formatSchedule } from "@/features/exams/exams"
import Pagination, { usePaged } from "@/shared/Pagination"

export default function UpcomingExamsPanel() {
  const now = useNow()
  const { data, error, loading, reload } = useAsync(examsApi.upcoming, [])
  const exams = (data ?? []).filter((exam) => examStatus(exam, now) !== "finished")
  const pager = usePaged(exams)
  const count = (status: string) => exams.filter((exam) => examStatus(exam, now) === status).length

  return (
    <Panel>
      <PanelToolbar>
        <div>
          <h2 className="type-section-title text-fg">Ujian mendatang</h2>
          <p className="type-caption text-fg-muted">
            {data
              ? `${count("ongoing")} berlangsung · ${count("scheduled")} terjadwal · ${count("draft")} belum diterbitkan`
              : "Memuat…"}
          </p>
        </div>
      </PanelToolbar>
      {loading && !data ? (
        <LoadingRows rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : exams.length === 0 ? (
        <EmptyState icon={CalendarClock} title="Tidak ada ujian mendatang" />
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Ujian</Th>
                <Th>Status</Th>
                <Th>Jadwal</Th>
                <Th>Kelas</Th>
              </tr>
            </thead>
            <tbody>
              {pager.items.map((exam) => (
                <Tr key={exam.id}>
                  <Td className="max-w-80">
                    <Link
                      to={`/courses/${exam.course.id}/exams/${exam.id}`}
                      className="line-clamp-1 type-label text-fg hover:text-primary-700 hover:underline"
                    >
                      {exam.title}
                    </Link>
                    <span className="block type-caption text-fg-muted">
                      {exam.course.code} · {exam.course.name}
                    </span>
                  </Td>
                  <Td>
                    <ExamStatusBadge status={examStatus(exam, now)} />
                  </Td>
                  <Td className="tabular-nums">{formatSchedule(exam)}</Td>
                  <Td className="max-w-48">
                    <span className="line-clamp-2">{exam.classes.map((cls) => cls.name).join(", ") || "-"}</span>
                  </Td>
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
