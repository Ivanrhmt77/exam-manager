import { Link } from "react-router"
import { Award, CalendarClock, ClipboardList, PlayCircle, Users } from "lucide-react"
import { useCurrentUser } from "@/lib/auth"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import StatCard from "@/shared/StatCard"
import { formatGrade, toGrade } from "@/features/exams/exams"
import { studentApi } from "@/features/student/api"
import StudentExamTable from "@/features/student/StudentExamTable"
import { examPhase, sortByPhase, studentAction } from "@/features/student/studentExams"

const RECENT_LIMIT = 5

export default function StudentDashboardPage() {
  const user = useCurrentUser()
  const now = useNow()
  const exams = useAsync(() => studentApi.exams(), [])
  const classes = useAsync(studentApi.classes, [])
  const all = exams.data ?? []
  const upcoming = sortByPhase(
    all.filter((exam) => examPhase(exam, now) !== "closed"),
    now,
  )
  const open = all.filter((exam) => studentAction(exam, now) === "start" || studentAction(exam, now) === "resume")
  const graded = all
    .filter((exam) => studentAction(exam, now) === "result")
    .sort((a, b) => b.ends_at.localeCompare(a.ends_at))
  const grades = graded.map((exam) => toGrade(exam.attempt.score ?? 0, exam.total_points))
  const average = grades.length ? grades.reduce((total, grade) => total + grade, 0) / grades.length : null
  const activeClasses = (classes.data ?? []).filter((item) => item.status === "active").length

  return (
    <Page>
      <PageHeader title={`Selamat datang, ${user.name}`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={PlayCircle}
          label="Ujian dapat dikerjakan"
          value={exams.data ? open.length : "–"}
          hint={exams.data ? "Sedang dibuka sekarang" : undefined}
          to="/student/exams"
        />
        <StatCard
          icon={CalendarClock}
          label="Ujian mendatang"
          value={exams.data ? all.filter((exam) => examPhase(exam, now) === "upcoming").length : "–"}
          to="/student/exams"
        />
        <StatCard
          icon={Award}
          label="Rata-rata nilai"
          value={exams.data ? (average === null ? "–" : formatGrade(average)) : "–"}
          hint={exams.data ? `dari ${graded.length} ujian bernilai` : undefined}
        />
        <StatCard
          icon={Users}
          label="Kelas aktif"
          value={classes.data ? activeClasses : "–"}
          hint={classes.data ? `dari ${classes.data.length} kelas` : undefined}
          to="/student/classes"
        />
      </div>
      <Section
        flush
        title="Ujian berlangsung dan mendatang"
        actions={
          <Link to="/student/exams" className="type-label text-primary-700 hover:underline">
            Lihat semua ujian
          </Link>
        }
      >
        {exams.loading && !exams.data ? (
          <LoadingRows rows={3} />
        ) : exams.error ? (
          <ErrorState error={exams.error} onRetry={exams.reload} />
        ) : upcoming.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="Tidak ada ujian dalam waktu dekat"
            description="Ujian dari dosen untuk kelas Anda akan tampil di sini."
          />
        ) : (
          <StudentExamTable exams={upcoming} now={now} />
        )}
      </Section>
      <Section flush title="Nilai terbaru">
        {exams.loading && !exams.data ? (
          <LoadingRows rows={3} />
        ) : exams.error ? (
          <ErrorState error={exams.error} onRetry={exams.reload} />
        ) : graded.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Belum ada nilai" description="Nilai tampil setelah ujian dinilai." />
        ) : (
          <ul className="divide-y divide-line-subtle">
            {graded.slice(0, RECENT_LIMIT).map((exam, index) => (
              <li key={exam.id}>
                <Link
                  to={`/student/exams/${exam.id}/result`}
                  className="flex min-h-16 items-center gap-4 px-5 py-3 transition-colors outline-none hover:bg-surface-muted focus-visible:bg-surface-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate type-label text-fg">{exam.title}</span>
                    <span className="block truncate type-caption text-fg-muted">
                      {exam.course.code} · {exam.course.name}
                    </span>
                  </span>
                  <span className="type-item-title text-fg tabular-nums">{formatGrade(grades[index])}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </Page>
  )
}
