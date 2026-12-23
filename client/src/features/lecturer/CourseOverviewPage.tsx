import { Link } from "react-router"
import { CalendarX, ClipboardList, FileQuestion, FileText, Layers, Tags, Users } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { cn } from "@/lib/utils"
import AttentionList from "@/shared/AttentionList"
import Badge from "@/shared/Badge"
import { ClassStatusBadge } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import StatCard from "@/shared/StatCard"
import { Table, Td, Th, Tr } from "@/shared/Table"
import { CATEGORY_LABELS, DELIVERY_LABELS, formatPeriod, formatSchedule, type ClassStatus } from "@/shared/academic"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { lecturerApi, type LecturerSummary } from "@/features/lecturer/api"
import { lecturerAttention } from "@/features/lecturer/attention"
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type Difficulty,
  type QuestionType,
} from "@/features/questions/questions"
import Pagination, { usePaged } from "@/shared/Pagination"

const STATUS_ORDER: ClassStatus[] = ["active", "upcoming", "completed"]
const TYPE_BARS: Record<QuestionType, string> = {
  multiple_choice: "bg-primary-500",
  true_false: "bg-warning-500",
  short_answer: "bg-success-500",
  essay: "bg-violet-500",
}
const DIFFICULTY_BARS: Record<Difficulty, string> = {
  easy: "bg-success-500",
  medium: "bg-warning-500",
  hard: "bg-danger-500",
}

function Breakdown<K extends string>({
  title,
  counts,
  labels,
  colors,
  total,
}: {
  title: string
  counts: Record<K, number> | null
  labels: Record<K, string>
  colors: Record<K, string>
  total: number
}) {
  return (
    <div className="space-y-3">
      <h3 className="type-label text-fg-secondary">{title}</h3>
      <ul className="space-y-2.5">
        {(Object.keys(labels) as K[]).map((key) => {
          const count = counts?.[key] ?? 0
          const percent = total > 0 ? Math.round((count / total) * 100) : 0
          return (
            <li key={key} className="space-y-1">
              <div className="flex items-center justify-between type-caption">
                <span className="text-fg-secondary">{labels[key]}</span>
                <span className="text-fg tabular-nums">{counts ? `${count} (${percent}%)` : "–"}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
                <div
                  className={cn("h-full rounded-full transition-[width] duration-500 ease-out", colors[key])}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default function CourseOverviewPage() {
  const course = useCourse()
  const classesState = useAsync(lecturerApi.classes, [])
  const summary = useAsync(() => lecturerApi.courseSummary(course.id), [course.id])
  const data: LecturerSummary | null = summary.data
  const base = `/courses/${course.id}`
  const classes = (classesState.data ?? [])
    .filter((item) => item.course.id === course.id)
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status))
  const pager = usePaged(classes)
  const value = (pick: (s: LecturerSummary) => number) => (data ? pick(data) : "–")

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: "Mata Kuliah Saya", to: "/courses" }]}
        title={course.name}
        meta={
          <>
            <span className="type-code text-fg-muted">{course.code}</span>
            <Badge tone="primary">{course.credits} SKS</Badge>
            <Badge>{CATEGORY_LABELS[course.category]}</Badge>
            <Badge>{DELIVERY_LABELS[course.delivery_type]}</Badge>
            <span className="type-caption text-fg-muted">
              Pengampu: {course.lecturers.map((lecturer) => lecturer.name).join(", ") || "-"}
            </span>
          </>
        }
        description={course.description ?? undefined}
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          icon={Users}
          label="Kelas aktif"
          value={value((s) => s.active_classes)}
          hint={data ? `${data.active_students} mahasiswa` : undefined}
        />
        <StatCard
          icon={FileText}
          label="Materi siap"
          value={value((s) => s.materials.ready)}
          hint={data ? `dari ${data.materials.total} materi` : undefined}
          to={`${base}/materials`}
        />
        <StatCard icon={Tags} label="Topik" value={value((s) => s.topics)} to={`${base}/topics`} />
        <StatCard
          icon={FileQuestion}
          label="Soal di bank soal"
          value={value((s) => s.questions.total)}
          hint={data ? `${data.questions.ai} dari AI · ${data.questions.total - data.questions.ai} manual` : undefined}
          to={`${base}/bank`}
        />
        <StatCard icon={Layers} label="Paket soal" value={value((s) => s.question_sets)} to={`${base}/question-sets`} />
        <StatCard
          icon={ClipboardList}
          label="Ujian"
          value={value((s) => s.exams.draft + s.exams.scheduled + s.exams.ongoing + s.exams.finished)}
          hint={data ? `${data.exams.ongoing} berlangsung · ${data.exams.scheduled} terjadwal` : undefined}
          to={`${base}/exams`}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section flush title="Perlu tindakan">
          {summary.error ? (
            <ErrorState error={summary.error} onRetry={summary.reload} />
          ) : (
            <AttentionList
              items={data ? lecturerAttention(data, course.id) : []}
              loading={!data}
              emptyText="Tidak ada yang perlu ditindaklanjuti."
            />
          )}
        </Section>
        <Section title="Komposisi bank soal">
          <div className="grid gap-6 sm:grid-cols-2">
            <Breakdown
              title="Tipe soal"
              counts={data?.questions.by_type ?? null}
              labels={QUESTION_TYPE_LABELS}
              colors={TYPE_BARS}
              total={data?.questions.total ?? 0}
            />
            <Breakdown
              title="Tingkat kesulitan"
              counts={data?.questions.by_difficulty ?? null}
              labels={DIFFICULTY_LABELS}
              colors={DIFFICULTY_BARS}
              total={data?.questions.total ?? 0}
            />
          </div>
        </Section>
      </div>
      <Section flush title="Kelas Anda">
        {classesState.loading && !classesState.data ? (
          <LoadingRows />
        ) : classesState.error ? (
          <ErrorState error={classesState.error} onRetry={classesState.reload} />
        ) : classes.length === 0 ? (
          <EmptyState icon={CalendarX} title="Belum ada kelas" description="Kelas dibuat oleh admin." />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Kelas</Th>
                  <Th>Periode</Th>
                  <Th>Jadwal</Th>
                  <Th>Peserta</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {pager.items.map((item) => (
                  <Tr key={item.id}>
                    <Td>
                      <Link
                        to={`/classes/${item.id}`}
                        className="type-label text-fg hover:text-primary-700 hover:underline"
                      >
                        {item.name}
                      </Link>
                    </Td>
                    <Td>{formatPeriod(item.academic_year, item.term)}</Td>
                    <Td>
                      {formatSchedule(item)}
                      {item.room && <p className="type-caption text-fg-muted">{item.room}</p>}
                    </Td>
                    <Td className="tabular-nums">{item.student_count}</Td>
                    <Td>
                      <ClassStatusBadge status={item.status} />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination {...pager.props} />
          </>
        )}
      </Section>
    </Page>
  )
}
