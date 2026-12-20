import Badge from "@/shared/Badge"
import { EXAM_STATUS_LABELS, type ExamStatus } from "@/features/exams/exams"

const TONES = { unscheduled: "warning", scheduled: "primary", ongoing: "success", finished: "neutral" } as const

export default function ExamStatusBadge({ status }: { status: ExamStatus }) {
  return (
    <Badge tone={TONES[status]}>
      {status === "ongoing" && <span className="mr-1.5 size-1.5 animate-pulse rounded-full bg-success-500" aria-hidden="true" />}
      {EXAM_STATUS_LABELS[status]}
    </Badge>
  )
}
