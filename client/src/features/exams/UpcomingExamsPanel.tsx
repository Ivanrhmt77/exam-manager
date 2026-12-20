import { Link } from "react-router"
import { CalendarClock } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { examsApi } from "@/features/exams/api"
import ExamStatusBadge from "@/features/exams/ExamStatusBadge"
import { examStatus, formatSchedule } from "@/features/exams/exams"

export default function UpcomingExamsPanel() {
  const now = useNow()
  const { data, error, loading, reload } = useAsync(examsApi.upcoming, [])
  const exams = (data ?? []).filter((exam) => examStatus(exam, now) !== "finished")
  const count = (status: string) => exams.filter((exam) => examStatus(exam, now) === status).length

  return (
    <Panel>
      <PanelToolbar>
        <div>
          <h2 className="type-title-md text-neutral-900">Ujian berlangsung dan terjadwal</h2>
          <p className="type-body-sm text-neutral-500">
            {data
              ? `${count("ongoing")} berlangsung · ${count("scheduled")} terjadwal · ${count("draft")} belum diterbitkan`
              : "Ujian yang Anda buat"}
          </p>
        </div>
      </PanelToolbar>
      {loading && !data ? (
        <LoadingRows rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : exams.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Tidak ada ujian berlangsung atau terjadwal"
          description="Ujian yang sudah dijadwalkan dan belum selesai tampil di sini."
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Status</Th>
              <Th>Ujian</Th>
              <Th>Kelas</Th>
              <Th>Jadwal</Th>
            </tr>
          </thead>
          <tbody>
            {exams.map((exam) => (
              <Tr key={exam.id}>
                <Td>
                  <ExamStatusBadge status={examStatus(exam, now)} />
                </Td>
                <Td className="max-w-80">
                  <Link
                    to={`/courses/${exam.course.id}/exams/${exam.id}`}
                    className="line-clamp-1 type-label-lg text-neutral-900 hover:text-primary-700 hover:underline"
                  >
                    {exam.title}
                  </Link>
                  <span className="block type-body-sm text-neutral-500">
                    {exam.course.code} · {exam.course.name}
                  </span>
                </Td>
                <Td className="max-w-48">
                  <span className="line-clamp-2">{exam.classes.map((cls) => cls.name).join(", ") || "-"}</span>
                </Td>
                <Td className="tabular-nums">{formatSchedule(exam)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  )
}
