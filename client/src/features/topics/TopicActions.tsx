import { GitMerge, Pencil, Split, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { TopicDetail } from "@/features/topics/api"

type TopicActionsProps = {
  topic: TopicDetail
  topicCount: number
  onEdit: () => void
  onMerge: () => void
  onSplit: () => void
  onDelete?: () => void
}

export default function TopicActions({ topic, topicCount, onEdit, onMerge, onSplit, onDelete }: TopicActionsProps) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Ubah ${topic.name}`} title="Ubah">
        <Pencil aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onMerge}
        disabled={topicCount < 2}
        aria-label={`Gabungkan ${topic.name}`}
        title="Gabungkan dengan topik lain"
      >
        <GitMerge aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onSplit}
        disabled={topic.merged.length === 0}
        aria-label={`Pisahkan ${topic.name}`}
        title={topic.merged.length === 0 ? "Pisahkan (topik ini bukan hasil gabungan)" : "Pisahkan topik yang pernah digabung"}
      >
        <Split aria-hidden="true" />
      </Button>
      {onDelete && (
        <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label={`Hapus ${topic.name}`} title="Hapus">
          <Trash2 className="text-danger-600" aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}
