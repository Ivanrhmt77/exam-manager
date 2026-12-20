import { useParams } from "react-router"
import { ClipboardList } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import BackLink from "@/shared/BackLink"
import { ClassInfo, ClassStatusBadge } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel, PanelToolbar } from "@/shared/Table"
import { studentApi } from "@/features/student/api"
import StudentExamTable from "@/features/student/StudentExamTable"
import { sortByPhase } from "@/features/student/studentExams"

export default function StudentClassDetailPage() {
  const { id = "" } = useParams()
  const now = useNow()
  const detail = useAsync(() => studentApi.classDetail(id), [id])
  const exams = useAsync(() => studentApi.exams(id), [id])
  const item = detail.data

  return (
    <div className="space-y-5 p-6">
      <BackLink to="/student/classes">Kembali ke kelas saya</BackLink>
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
            <PanelToolbar>
              <h2 className="type-title-md text-neutral-900">Ujian</h2>
            </PanelToolbar>
            {exams.loading && !exams.data ? (
              <LoadingRows rows={3} />
            ) : exams.error ? (
              <ErrorState error={exams.error} onRetry={exams.reload} />
            ) : !exams.data?.length ? (
              <EmptyState
                icon={ClipboardList}
                title="Belum ada ujian"
                description="Ujian kelas ini tampil setelah diterbitkan dosen."
              />
            ) : (
              <StudentExamTable exams={sortByPhase(exams.data, now)} now={now} showCourse={false} />
            )}
          </Panel>
        </>
      )}
    </div>
  )
}
