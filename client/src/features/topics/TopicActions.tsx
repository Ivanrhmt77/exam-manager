import { GitMerge, Pencil, Split, Trash2 } from "lucide-react"
import RowActions from "@/shared/RowActions"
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
    <RowActions
      name={topic.name}
      primary={{ label: "Edit", icon: Pencil, onClick: onEdit }}
      actions={[
        { label: "Gabungkan dengan topik lain", icon: GitMerge, disabled: topicCount < 2, onSelect: onMerge },
        { label: "Pisahkan gabungan", icon: Split, hidden: topic.merged.length === 0, onSelect: onSplit },
        { label: "Hapus topik", icon: Trash2, danger: true, hidden: !onDelete, onSelect: () => onDelete?.() },
      ]}
    />
  )
}
