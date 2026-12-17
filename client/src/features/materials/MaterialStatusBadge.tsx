import { Loader2 } from "lucide-react"
import Badge from "@/shared/Badge"
import { STATUS_LABELS, STATUS_TONES, isProcessing, type MaterialStatus } from "@/features/materials/materials"

export default function MaterialStatusBadge({ status }: { status: MaterialStatus }) {
  return (
    <Badge tone={STATUS_TONES[status]}>
      {isProcessing(status) && <Loader2 className="mr-1 size-3 animate-spin" aria-hidden="true" />}
      {STATUS_LABELS[status]}
    </Badge>
  )
}
