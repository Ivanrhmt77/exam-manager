import { Link } from "react-router"
import { CalendarClock } from "lucide-react"
import { useCurrentUser } from "@/lib/auth"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel, PanelToolbar } from "@/shared/Table"
import { studentApi } from "@/features/student/api"
import StudentExamTable from "@/features/student/StudentExamTable"
import { examPhase, sortByPhase } from "@/features/student/studentExams"

export default function StudentDashboardPage() {
  const user = useCurrentUser()
  const now = useNow()
  const { data, error, loading, reload } = useAsync(() => studentApi.exams(), [])
  const exams = sortByPhase((data ?? []).filter((exam) => examPhase(exam, now) !== "closed"), now)

  return (
    <div className="space-y-5 p-6">
      <PageHeader title={`Selamat datang, ${user.name}`} description="Ujian yang sedang berlangsung dan akan datang." />
      <Panel>
        <PanelToolbar>
          <h2 className="type-title-md text-neutral-900">Ujian berlangsung dan akan datang</h2>
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows rows={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : exams.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="Tidak ada ujian berlangsung atau akan datang"
            description="Ujian yang diterbitkan dosen untuk kelas Anda tampil di sini."
          />
        ) : (
          <StudentExamTable exams={exams} now={now} />
        )}
      </Panel>
      <div className="flex flex-wrap gap-3">
        <Link to="/student/classes" className="type-label-lg text-primary-700 hover:underline">
          Lihat kelas saya
        </Link>
        <Link to="/student/exams" className="type-label-lg text-primary-700 hover:underline">
          Lihat semua ujian
        </Link>
      </div>
    </div>
  )
}
