import { Link } from "react-router"
import { ArrowRight, BookOpen, ClipboardList, FileQuestion, Users } from "lucide-react"
import { useCurrentUser } from "@/lib/auth"
import { useAsync } from "@/lib/useAsync"
import AttentionList from "@/shared/AttentionList"
import { ErrorState } from "@/shared/DataState"
import { Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import StatCard from "@/shared/StatCard"
import { lecturerApi } from "@/features/lecturer/api"
import { lecturerAttention } from "@/features/lecturer/attention"
import UpcomingExamsPanel from "@/features/exams/UpcomingExamsPanel"

export default function LecturerDashboardPage() {
  const user = useCurrentUser()
  const summary = useAsync(lecturerApi.summary, [])
  const courses = useAsync(lecturerApi.courses, [])
  const data = summary.data
  const value = (pick: (s: NonNullable<typeof data>) => number) => (data ? pick(data) : "–")

  return (
    <Page>
      <PageHeader title={`Selamat datang, ${user.name}`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={BookOpen} label="Mata kuliah" value={value((s) => s.courses)} to="/courses" />
        <StatCard
          icon={Users}
          label="Kelas aktif"
          value={value((s) => s.active_classes)}
          hint={data ? `${data.active_students} mahasiswa` : undefined}
          to="/classes"
        />
        <StatCard
          icon={FileQuestion}
          label="Soal di bank soal"
          value={value((s) => s.questions.total)}
          hint={data ? `${data.questions.ai} dari AI · ${data.question_sets} paket soal` : undefined}
        />
        <StatCard
          icon={ClipboardList}
          label="Ujian berlangsung"
          value={value((s) => s.exams.ongoing)}
          hint={data ? `${data.exams.scheduled} terjadwal · ${data.exams.draft} draf` : undefined}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Section flush title="Perlu tindakan" description="Pekerjaan yang menunggu Anda di semua mata kuliah.">
          {summary.error ? (
            <ErrorState error={summary.error} onRetry={summary.reload} />
          ) : (
            <AttentionList
              items={data ? lecturerAttention(data) : []}
              loading={!data}
              emptyText="Tidak ada yang perlu ditindaklanjuti."
            />
          )}
        </Section>
        <Section flush title="Mata kuliah Anda">
          {courses.error ? (
            <ErrorState error={courses.error} onRetry={courses.reload} />
          ) : (
            <ul className="divide-y divide-line-subtle">
              {(courses.data ?? [null, null, null]).map((course, index) => (
                <li key={course?.id ?? index}>
                  {course ? (
                    <Link
                      to={`/courses/${course.id}`}
                      className="group flex min-h-16 items-center gap-3 px-5 py-3 transition-colors outline-none hover:bg-surface-muted focus-visible:bg-surface-muted"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate type-label text-fg">{course.name}</span>
                        <span className="block type-caption text-fg-muted">
                          {course.code} ·{" "}
                          {course.active_class_count > 0
                            ? `${course.active_class_count} kelas aktif`
                            : "Tidak ada kelas aktif"}
                        </span>
                      </span>
                      <ArrowRight
                        className="size-4 text-fg-subtle transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary-600"
                        aria-hidden="true"
                      />
                    </Link>
                  ) : (
                    <div className="flex h-16 items-center px-5">
                      <span className="h-3.5 w-2/3 animate-pulse rounded bg-surface-hover" />
                    </div>
                  )}
                </li>
              ))}
              {courses.data?.length === 0 && (
                <li className="flex h-16 items-center px-5 type-body text-fg-muted">
                  Anda belum menjadi pengampu mata kuliah mana pun.
                </li>
              )}
            </ul>
          )}
        </Section>
      </div>
      <UpcomingExamsPanel />
    </Page>
  )
}
