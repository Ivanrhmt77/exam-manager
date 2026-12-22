import { Link } from "react-router"
import { ArrowRight, BookX } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import { EmptyState, ErrorState } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { DELIVERY_LABELS } from "@/shared/academic"
import { Panel } from "@/shared/Table"
import { lecturerApi } from "@/features/lecturer/api"

function ActiveClasses({ count }: { count: number }) {
  const active = count > 0
  return (
    <span
      className={
        active
          ? "inline-flex items-center gap-1.5 rounded-full bg-success-50 px-2.5 py-1 type-label-sm text-success-700"
          : "inline-flex items-center gap-1.5 rounded-full bg-surface-hover px-2.5 py-1 type-label-sm text-fg-muted"
      }
    >
      <span
        className={active ? "size-1.5 rounded-full bg-success-500" : "size-1.5 rounded-full bg-neutral-400"}
        aria-hidden="true"
      />
      {active ? `${count} kelas aktif` : "Tidak ada kelas aktif"}
    </span>
  )
}

export default function MyCoursesPage() {
  const { data, error, loading, reload } = useAsync(lecturerApi.courses, [])

  return (
    <Page>
      <PageHeader title="Mata Kuliah Saya" />
      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Memuat data">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-36 animate-pulse rounded-xl border border-line bg-surface" />
          ))}
        </div>
      ) : error ? (
        <Panel>
          <ErrorState error={error} onRetry={reload} />
        </Panel>
      ) : (data ?? []).length === 0 ? (
        <Panel>
          <EmptyState
            icon={BookX}
            title="Belum ada mata kuliah"
            description="Mata kuliah muncul di sini setelah admin menugaskan Anda."
          />
        </Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(data ?? []).map((course) => (
            <Link
              key={course.id}
              to={`/courses/${course.id}`}
              className="group flex flex-col rounded-xl border border-line bg-surface p-5 transition duration-200 outline-none hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="type-code text-fg-muted">{course.code}</span>
                <Badge tone="primary">{course.credits} SKS</Badge>
              </div>
              <h2 className="mt-1.5 type-section-title text-fg transition-colors group-hover:text-primary-700">
                {course.name}
              </h2>
              {course.description && (
                <p className="mt-1 line-clamp-2 type-caption text-fg-muted">{course.description}</p>
              )}
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Badge>{course.category}</Badge>
                <Badge>{DELIVERY_LABELS[course.delivery_type]}</Badge>
              </div>
              {course.lecturers.length > 1 && (
                <p className="mt-3 type-caption text-fg-muted">
                  Diampu bersama {course.lecturers.length - 1} dosen lain
                </p>
              )}
              <div className="mt-auto pt-4">
                <div className="flex items-center justify-between gap-3 border-t border-line-subtle pt-4">
                  <span className="inline-flex items-center gap-1.5 type-label text-primary-700">
                    Buka mata kuliah
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                  <ActiveClasses count={course.active_class_count} />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Page>
  )
}
