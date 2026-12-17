import { Link } from "react-router"
import { BookX, FileText } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import { EmptyState, ErrorState } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { DELIVERY_LABELS } from "@/shared/academic"
import { lecturerApi } from "@/features/lecturer/api"

export default function MyCoursesPage() {
  const { data, error, loading, reload } = useAsync(lecturerApi.courses, [])

  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Mata Kuliah Saya" description="Mata kuliah yang ditugaskan kepada Anda oleh Admin." />
      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Memuat data">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-36 animate-pulse rounded-xl border border-neutral-200 bg-white" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-neutral-200 bg-white">
          <ErrorState error={error} onRetry={reload} />
        </div>
      ) : (data ?? []).length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white">
          <EmptyState icon={BookX} title="Belum ada mata kuliah" description="Hubungi Admin untuk ditugaskan ke mata kuliah." />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(data ?? []).map((course) => (
              <article key={course.id} className="flex flex-col rounded-xl border border-neutral-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="type-code text-neutral-500">{course.code}</span>
                  <Badge tone="primary">{course.credits} SKS</Badge>
                </div>
                <h2 className="mt-2 type-title-lg text-neutral-900">{course.name}</h2>
                {course.description && <p className="mt-1 line-clamp-2 type-body-sm text-neutral-500">{course.description}</p>}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  <Badge>{course.category}</Badge>
                  <Badge>{DELIVERY_LABELS[course.delivery_type]}</Badge>
                </div>
                <p className="mt-auto pt-4 type-body-sm text-neutral-500">
                  Pengampu: {course.lecturers.map((lecturer) => lecturer.name).join(", ")}
                </p>
                <Link
                  to={`/courses/${course.id}/materials`}
                  className="mt-4 inline-flex items-center gap-1.5 self-start rounded-md type-label-lg text-primary-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  Kelola materi
                </Link>
              </article>
          ))}
        </div>
      )}
    </div>
  )
}
