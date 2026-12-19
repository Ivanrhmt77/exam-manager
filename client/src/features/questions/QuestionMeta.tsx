import Badge from "@/shared/Badge"
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_TONES,
  type Question,
  type SourceLabel,
} from "@/features/questions/questions"

export function QuestionBadges({ question }: { question: Question }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge tone={QUESTION_TYPE_TONES[question.question_type]}>{QUESTION_TYPE_LABELS[question.question_type]}</Badge>
      <Badge>{DIFFICULTY_LABELS[question.difficulty]}</Badge>
      {question.source === "ai" && <Badge tone="primary">AI</Badge>}
    </span>
  )
}

export function SourceName({ label }: { label: SourceLabel | null }) {
  if (!label) return <span className="text-neutral-400">-</span>
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span>{label.name}</span>
      {label.note && <Badge tone="warning">{label.note}</Badge>}
    </span>
  )
}
