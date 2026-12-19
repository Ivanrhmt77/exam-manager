import { Link } from "react-router"
import { BookOpen, CalendarX, UserRound, Users } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import { ClassStatusBadge } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import StatCard from "@/shared/StatCard"
import { Panel, Table, Td, Th, Tr } from "@/shared/Table"
import { CATEGORY_LABELS, DELIVERY_LABELS, formatPeriod, formatSchedule, type ClassStatus } from "@/shared/academic"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { lecturerApi } from "@/features/lecturer/api"

const STATUS_ORDER: ClassStatus[] = ["active", "upcoming", "completed"]

export default function CourseOverviewPage() {
  const course = useCourse()
  const { data, error, loading, reload } = useAsync(lecturerApi.classes, [])
  const classes = (data ?? [])
    .filter((item) => item.course.id === course.id)
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status))
  const active = classes.filter((item) => item.status === "active")
  const students = active.reduce((total, item) => total + item.student_count, 0)
  const pending = loading && !data

  return (
    <div className="space-y-5 p-6">
      <PageHeader title={course.name} description={course.description ?? undefined} />
      <div className="-mt-2 flex flex-wrap items-center gap-2">
        <span className="type-code text-neutral-500">{course.code}</span>
        <Badge tone="primary">{course.credits} SKS</Badge>
        <Badge>{CATEGORY_LABELS[course.category]}</Badge>
        <Badge>{DELIVERY_LABELS[course.delivery_type]}</Badge>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={BookOpen} label="Kelas aktif" value={pending || error ? "–" : active.length} />
        <StatCard icon={Users} label="Mahasiswa di kelas aktif" value={pending || error ? "–" : students} />
        <StatCard
          icon={UserRound}
          label="Pengampu"
          value={course.lecturers.length}
          hint={course.lecturers.map((lecturer) => lecturer.name).join(", ")}
        />
      </div>
      <Panel>
        <div className="border-b border-neutral-200 px-5 py-4">
          <h2 className="type-title-md text-neutral-900">Kelas Saya</h2>
          <p className="type-body-sm text-neutral-500">Kelas mata kuliah ini yang Anda ampu, dari semua periode.</p>
        </div>
        {pending ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : classes.length === 0 ? (
          <EmptyState icon={CalendarX} title="Belum ada kelas" description="Kelas mata kuliah ini dibuat oleh Admin." />
        ) : (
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
              {classes.map((item) => (
                <Tr key={item.id}>
                  <Td>
                    <Link to={`/classes/${item.id}`} className="font-medium text-primary-700 hover:underline">
                      {item.name}
                    </Link>
                  </Td>
                  <Td>{formatPeriod(item.academic_year, item.term)}</Td>
                  <Td>
                    {formatSchedule(item)}
                    {item.room && <p className="type-body-sm text-neutral-500">{item.room}</p>}
                  </Td>
                  <Td className="tabular-nums">{item.student_count}</Td>
                  <Td>
                    <ClassStatusBadge status={item.status} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  )
}
