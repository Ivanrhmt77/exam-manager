import { Link } from "react-router"
import { BookOpen, Users, UserRound } from "lucide-react"
import { useCurrentUser } from "@/lib/auth"
import { useAsync } from "@/lib/useAsync"
import { ErrorState } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import StatCard from "@/shared/StatCard"
import { Panel } from "@/shared/Table"
import { lecturerApi } from "@/features/lecturer/api"
import UpcomingExamsPanel from "@/features/exams/UpcomingExamsPanel"

export default function LecturerDashboardPage() {
  const user = useCurrentUser()
  const courses = useAsync(lecturerApi.courses, [])
  const classes = useAsync(lecturerApi.classes, [])
  const error = courses.error ?? classes.error
  const activeClasses = (classes.data ?? []).filter((item) => item.status === "active")
  const students = activeClasses.reduce((total, item) => total + item.student_count, 0)

  return (
    <div className="space-y-5 p-6">
      <PageHeader title={`Selamat datang, ${user.name}`} description="Ringkasan mata kuliah dan kelas yang Anda ampu." />
      {error ? (
        <Panel>
          <ErrorState
            error={error}
            onRetry={() => {
              courses.reload()
              classes.reload()
            }}
          />
        </Panel>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard icon={BookOpen} label="Mata kuliah" value={courses.data?.length ?? "–"} />
          <StatCard
            icon={Users}
            label="Kelas aktif"
            value={classes.data ? activeClasses.length : "–"}
            hint={classes.data ? `${classes.data.length} kelas seluruhnya` : undefined}
          />
          <StatCard icon={UserRound} label="Mahasiswa di kelas aktif" value={classes.data ? students : "–"} />
        </div>
      )}
      <UpcomingExamsPanel />
      <div className="flex flex-wrap gap-3">
        <Link to="/courses" className="type-label-lg text-primary-700 hover:underline">
          Lihat mata kuliah saya
        </Link>
        <Link to="/classes" className="type-label-lg text-primary-700 hover:underline">
          Lihat kelas saya
        </Link>
      </div>
    </div>
  )
}
