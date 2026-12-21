import { Link } from "react-router"
import { ArrowRight, GraduationCap, Library, UserRound, Users } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useCurrentUser } from "@/lib/auth"
import PageHeader from "@/shared/PageHeader"
import StatCard from "@/shared/StatCard"
import { ErrorState } from "@/shared/DataState"
import { Panel } from "@/shared/Table"
import { adminApi } from "@/features/admin/api"

const SHORTCUTS = [
  { to: "/admin/lecturers", label: "Kelola dosen", description: "Tambah akun, reset password, dan aktivasi." },
  { to: "/admin/study-programs", label: "Program studi", description: "Departemen dan program studi." },
  { to: "/admin/courses", label: "Kelola mata kuliah", description: "Data mata kuliah." },
  { to: "/admin/assignments", label: "Penugasan dosen", description: "Dosen pengampu setiap mata kuliah." },
  { to: "/admin/classes", label: "Kelola kelas", description: "Kelas per periode dan peserta kelas." },
  { to: "/admin/academic-calendar", label: "Kalender akademik", description: "Periode berjalan dan tanggal mulai periode berikutnya." },
]

export default function AdminDashboardPage() {
  const user = useCurrentUser()
  const { data, error, loading, reload } = useAsync(adminApi.summary, [])

  return (
    <div className="space-y-5 p-6">
      <PageHeader title={`Selamat datang, ${user.name}`} description="Ringkasan data akademik ExamManager." />
      {error ? (
        <Panel>
          <ErrorState error={error} onRetry={reload} />
        </Panel>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={UserRound} label="Dosen" value={loading || !data ? "–" : data.lecturers} />
          <StatCard icon={GraduationCap} label="Mahasiswa" value={loading || !data ? "–" : data.students} />
          <StatCard icon={Library} label="Mata kuliah" value={loading || !data ? "–" : data.courses} />
          <StatCard
            icon={Users}
            label="Kelas"
            value={loading || !data ? "–" : data.classes}
            hint={data ? `${data.active_classes} kelas aktif` : undefined}
          />
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {SHORTCUTS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="group rounded-xl border border-neutral-200 bg-white p-5 outline-none transition-shadow hover:shadow-sm focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <div className="flex items-center justify-between">
              <p className="type-title-md text-neutral-900">{item.label}</p>
              <ArrowRight className="size-4 text-neutral-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
            <p className="mt-1 type-body-sm text-neutral-500">{item.description}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
