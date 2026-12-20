import { Loader2 } from "lucide-react"
import Badge from "@/shared/Badge"
import {
  GENERATION_STATUS_LABELS,
  GENERATION_STATUS_TONES,
  isRunning,
  type Generation,
} from "@/features/generation/generation"

export default function GenerationStatusBadge({ generation }: { generation: Generation }) {
  return (
    <Badge tone={GENERATION_STATUS_TONES[generation.status]}>
      {isRunning(generation.status) && <Loader2 className="mr-1 size-3 animate-spin" aria-hidden="true" />}
      {GENERATION_STATUS_LABELS[generation.status]}
    </Badge>
  )
}
