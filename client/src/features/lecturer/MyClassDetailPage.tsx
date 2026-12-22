import { useParams } from "react-router"
import { Users } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { ClassInfo, ClassStatusBadge, ClassStudentsTable } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { lecturerApi } from "@/features/lecturer/api"
import ClassExamsPanel from "@/features/exams/ClassExamsPanel"

export default function MyClassDetailPage() {
  const { id = "" } = useParams()
  const detail = useAsync(() => lecturerApi.classDetail(id), [id])
  const students = useAsync(() => lecturerApi.classStudents(id), [id])
  const item = detail.data

  return (
    <Page>
      {detail.error ? (
        <Panel>
          <ErrorState error={detail.error} onRetry={detail.reload} />
        </Panel>
      ) : (
        <>
          <PageHeader
            breadcrumbs={[{ label: "Kelas Saya", to: "/classes" }]}
            title={item?.name ?? "Memuat kelas…"}
            meta={item && <ClassStatusBadge status={item.status} />}
            description={item ? `${item.course.code} · ${item.course.name}` : undefined}
          />
          {item && <ClassInfo item={item} />}
          <Panel>
            <div className="border-b border-line px-5 py-4">
              <h2 className="type-section-title text-fg">
                Peserta kelas{" "}
                <span className="type-body text-fg-muted tabular-nums">({students.data?.length ?? 0})</span>
              </h2>
            </div>
            {students.loading && !students.data ? (
              <LoadingRows />
            ) : students.error ? (
              <ErrorState error={students.error} onRetry={students.reload} />
            ) : (students.data ?? []).length === 0 ? (
              <EmptyState icon={Users} title="Belum ada peserta" description="Peserta kelas ditambahkan oleh admin." />
            ) : (
              <ClassStudentsTable students={students.data ?? []} />
            )}
          </Panel>
          {item && <ClassExamsPanel classId={item.id} courseId={item.course.id} />}
        </>
      )}
    </Page>
  )
}
