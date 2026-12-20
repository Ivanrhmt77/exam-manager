import { useParams } from "react-router"
import { Users } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import BackLink from "@/shared/BackLink"
import { ClassInfo, ClassStatusBadge, ClassStudentsTable } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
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
    <div className="space-y-5 p-6">
      <BackLink to="/classes">Kembali ke kelas saya</BackLink>
      {detail.error ? (
        <Panel>
          <ErrorState error={detail.error} onRetry={detail.reload} />
        </Panel>
      ) : (
        <>
          <PageHeader
            title={item?.name ?? "Memuat kelas…"}
            description={item ? `${item.course.code} · ${item.course.name}` : undefined}
            actions={item && <ClassStatusBadge status={item.status} />}
          />
          {item && <ClassInfo item={item} />}
          <Panel>
            <div className="border-b border-neutral-200 px-4 py-3">
              <h2 className="type-title-md text-neutral-900">Peserta kelas</h2>
            </div>
            {students.loading && !students.data ? (
              <LoadingRows />
            ) : students.error ? (
              <ErrorState error={students.error} onRetry={students.reload} />
            ) : (students.data ?? []).length === 0 ? (
              <EmptyState icon={Users} title="Belum ada peserta" description="Peserta kelas ditambahkan oleh Admin." />
            ) : (
              <ClassStudentsTable students={students.data ?? []} />
            )}
          </Panel>
          {item && <ClassExamsPanel classId={item.id} courseId={item.course.id} />}
        </>
      )}
    </div>
  )
}
