import { ClipboardList } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { studentApi } from "@/features/student/api"
import StudentExamTable from "@/features/student/StudentExamTable"
import { sortByPhase } from "@/features/student/studentExams"

export default function StudentExamsPage() {
  const now = useNow()
  const { data, error, loading, reload } = useAsync(() => studentApi.exams(), [])

  return (
    <Page>
      <PageHeader title="Ujian" />
      <Panel>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState
            icon={ClipboardList}
            title="Belum ada ujian"
            description="Ujian dari dosen untuk kelas Anda akan tampil di sini."
          />
        ) : (
          <StudentExamTable exams={sortByPhase(data, now)} now={now} />
        )}
      </Panel>
    </Page>
  )
}
