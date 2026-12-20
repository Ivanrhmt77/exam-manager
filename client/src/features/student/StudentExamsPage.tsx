import { ClipboardList } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { studentApi } from "@/features/student/api"
import StudentExamTable from "@/features/student/StudentExamTable"
import { sortByPhase } from "@/features/student/studentExams"

export default function StudentExamsPage() {
  const now = useNow()
  const { data, error, loading, reload } = useAsync(() => studentApi.exams(), [])

  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Ujian" description="Ujian online dari kelas yang Anda ikuti." />
      <Panel>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState
            icon={ClipboardList}
            title="Belum ada ujian"
            description="Ujian tampil di sini setelah diterbitkan dosen untuk kelas Anda."
          />
        ) : (
          <StudentExamTable exams={sortByPhase(data, now)} now={now} />
        )}
      </Panel>
    </div>
  )
}
