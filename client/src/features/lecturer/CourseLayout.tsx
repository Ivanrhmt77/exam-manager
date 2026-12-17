import { Outlet, useOutletContext, useParams } from "react-router"
import { useAsync } from "@/lib/useAsync"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import type { Course } from "@/shared/academic"
import { lecturerApi } from "@/features/lecturer/api"

export function useCourse() {
  return useOutletContext<Course>()
}

export default function CourseLayout() {
  const { courseId = "" } = useParams()
  const { data, error, loading, reload } = useAsync(() => lecturerApi.course(courseId), [courseId])

  if (error) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-neutral-200 bg-white">
          <ErrorState error={error} onRetry={reload} />
        </div>
      </div>
    )
  }
  if (loading && !data) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-neutral-200 bg-white">
          <LoadingRows rows={3} />
        </div>
      </div>
    )
  }
  return <Outlet context={data} />
}
