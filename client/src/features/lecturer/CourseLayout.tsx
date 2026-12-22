import { Outlet, useOutletContext, useParams } from "react-router"
import { useAsync } from "@/lib/useAsync"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import type { Course } from "@/shared/academic"
import { Panel } from "@/shared/Table"
import { lecturerApi } from "@/features/lecturer/api"

export function useCourse() {
  return useOutletContext<Course>()
}

export default function CourseLayout() {
  const { courseId = "" } = useParams()
  const { data, error, loading, reload } = useAsync(() => lecturerApi.course(courseId), [courseId])

  if (error) {
    return (
      <Page>
        <Panel>
          <ErrorState error={error} onRetry={reload} />
        </Panel>
      </Page>
    )
  }
  if (loading && !data) {
    return (
      <Page>
        <Panel>
          <LoadingRows rows={3} />
        </Panel>
      </Page>
    )
  }
  return <Outlet context={data} />
}
