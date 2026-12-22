import { useParams } from "react-router"
import { ClipboardList } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { ClassInfo, ClassStatusBadge } from "@/shared/ClassViews"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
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
    <Page>
      {detail.error ? (
        <Panel>
          <ErrorState error={detail.error} onRetry={detail.reload} />
        </Panel>
      ) : (
        <>
          <PageHeader
            breadcrumbs={[{ label: "Kelas Saya", to: "/student/classes" }]}
            title={item?.name ?? "Memuat kelas…"}
            meta={
              item && (
                <>
                  <ClassStatusBadge status={item.status} />
                  <span className="type-caption text-fg-muted">
                    {item.course.code} · {item.course.name}
                  </span>
                </>
              )
            }
          />
          {item && <ClassInfo item={item} />}
          <Section flush title="Ujian">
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
          </Section>
        </>
      )}
    </Page>
  )
}
