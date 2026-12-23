import { Link } from "react-router"
import {
  ArrowRight,
  BookX,
  Building2,
  GraduationCap,
  KeyRound,
  Library,
  UserRound,
  UserX,
  Users,
  UsersRound,
} from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useCurrentUser } from "@/lib/auth"
import AttentionList, { type AttentionItem } from "@/shared/AttentionList"
import { ErrorState } from "@/shared/DataState"
import { DetailList, Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import StatCard from "@/shared/StatCard"
import { fetchCurrentPeriod, formatDate, formatPeriod } from "@/shared/academic"
import { adminApi, type AdminSummary } from "@/features/admin/api"

function attention(summary: AdminSummary): AttentionItem[] {
  const items: AttentionItem[] = []
  if (summary.courses_without_lecturer > 0)
    items.push({
      key: "courses",
      icon: BookX,
      title: `${summary.courses_without_lecturer} mata kuliah belum memiliki dosen pengampu`,
      detail: "Tambahkan dosen pengampu agar kelas dapat dibuat.",
      to: "/admin/assignments",
    })
  if (summary.active_classes_without_students > 0)
    items.push({
      key: "classes",
      icon: Users,
      title: `${summary.active_classes_without_students} kelas aktif belum memiliki peserta`,
      to: "/admin/classes",
    })
  if (summary.students_without_active_class > 0)
    items.push({
      key: "students",
      icon: UsersRound,
      title: `${summary.students_without_active_class} mahasiswa aktif belum masuk kelas periode ini`,
      to: "/admin/students",
    })
  if (summary.password_not_changed > 0)
    items.push({
      key: "password",
      icon: KeyRound,
      tone: "neutral",
      title: `${summary.password_not_changed} pengguna belum mengganti password awal`,
      detail: "Mereka diminta mengganti password saat pertama kali login.",
    })
  if (summary.inactive_users > 0)
    items.push({
      key: "inactive",
      icon: UserX,
      tone: "neutral",
      title: `${summary.inactive_users} akun dosen atau mahasiswa nonaktif`,
    })
  return items
}

export default function AdminDashboardPage() {
  const user = useCurrentUser()
  const { data, error, reload } = useAsync(adminApi.summary, [])
  const period = useAsync(fetchCurrentPeriod, [])
  const value = (pick: (s: AdminSummary) => number) => (data ? pick(data) : "–")

  return (
    <Page>
      <PageHeader title={`Selamat datang, ${user.name}`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={UserRound} label="Dosen" value={value((s) => s.lecturers)} to="/admin/lecturers" />
        <StatCard icon={GraduationCap} label="Mahasiswa" value={value((s) => s.students)} to="/admin/students" />
        <StatCard icon={Library} label="Mata kuliah" value={value((s) => s.courses)} to="/admin/courses" />
        <StatCard
          icon={Users}
          label="Kelas aktif"
          value={value((s) => s.active_classes)}
          hint={data ? `dari ${data.classes} kelas` : undefined}
          to="/admin/classes"
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Section flush title="Perlu perhatian">
          {error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : (
            <AttentionList items={data ? attention(data) : []} loading={!data} emptyText="Semua data sudah lengkap." />
          )}
        </Section>
        <div className="space-y-6">
          <Section
            title="Periode akademik"
            actions={
              <Link
                to="/admin/academic-calendar"
                className="inline-flex items-center gap-1 type-label text-primary-700 hover:underline"
              >
                Kalender
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            }
          >
            <DetailList
              columns={2}
              items={[
                {
                  label: "Sekarang",
                  value: period.data ? formatPeriod(period.data.academic_year, period.data.term) : "–",
                  wide: true,
                },
                { label: "Mulai", value: period.data ? formatDate(period.data.start_date) : "–" },
                {
                  label: "Berikutnya",
                  value: period.data
                    ? `${formatPeriod(period.data.next_academic_year, period.data.next_term)}, ${formatDate(period.data.next_start_date)}`
                    : "–",
                },
              ]}
            />
          </Section>
          <Section
            title="Struktur akademik"
            actions={
              <Link
                to="/admin/study-programs"
                className="inline-flex items-center gap-1 type-label text-primary-700 hover:underline"
              >
                Kelola
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            }
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary-50">
                <Building2 className="size-4.5 text-primary-600" aria-hidden="true" />
              </span>
              <p className="type-body text-fg-secondary">
                <span className="type-label text-fg tabular-nums">{value((s) => s.departments)}</span> departemen ·{" "}
                <span className="type-label text-fg tabular-nums">{value((s) => s.study_programs)}</span> program studi
              </p>
            </div>
          </Section>
        </div>
      </div>
    </Page>
  )
}
