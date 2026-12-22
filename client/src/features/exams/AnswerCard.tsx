import type { ReactNode } from "react"
import { Check, X } from "lucide-react"
import { cn } from "@/lib/utils"
import Badge from "@/shared/Badge"
import { QUESTION_TYPE_LABELS, QUESTION_TYPE_TONES } from "@/features/questions/questions"
import { KeywordList } from "@/features/questions/QuestionMeta"
import { formatPoints } from "@/features/question-sets/questionSets"
import { ANSWER_STATUS_LABELS, typoCount, type AnsweredQuestion } from "@/features/exams/exams"
import MathText from "@/shared/MathText"

const OPTION_LETTERS = "ABCDEFGHIJ"
const STATUS_TONES = {
  ungraded: "neutral",
  auto_graded: "primary",
  needs_review: "warning",
  failed: "danger",
  reviewed: "success",
} as const

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="type-label text-fg-secondary">{label}</p>
      <div className="mt-1 type-body whitespace-pre-line text-fg">{children}</div>
    </div>
  )
}

function StudentAnswer({ answer }: { answer: AnsweredQuestion }) {
  const { question } = answer
  if (question.question_type === "multiple_choice")
    return (
      <ul className="space-y-1.5">
        {question.options.map((option, index) => {
          const chosen = answer.selected_position === index + 1
          return (
            <li
              key={index}
              className={cn(
                "flex items-start gap-2 rounded-md border px-3 py-2",
                option.is_correct
                  ? "border-success-300 bg-success-50"
                  : chosen
                    ? "border-danger-300 bg-danger-50"
                    : "border-line",
              )}
            >
              <span className="type-label text-fg-muted">{OPTION_LETTERS[index]}.</span>
              <span className="flex-1 type-body whitespace-pre-line text-fg">
                <MathText text={option.content} />
              </span>
              {chosen && <span className="type-label-sm text-fg-secondary">Dipilih</span>}
              {option.is_correct && (
                <span className="inline-flex items-center gap-1 type-label-sm text-success-700">
                  <Check className="size-4" aria-hidden="true" />
                  Kunci
                </span>
              )}
            </li>
          )
        })}
      </ul>
    )
  if (question.question_type === "true_false") {
    const label = (value: string | null) => (value === "true" ? "Benar" : value === "false" ? "Salah" : "Tidak dijawab")
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Block label="Jawaban">{label(answer.answer_text)}</Block>
        <Block label="Kunci">{label(question.answer_key)}</Block>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <Block label="Jawaban">{answer.answer_text || <span className="text-fg-subtle">Tidak dijawab</span>}</Block>
      <Block label={question.question_type === "essay" ? "Jawaban model" : "Kunci"}>
        {question.answer_key ? <MathText text={question.answer_key} /> : "-"}
      </Block>
      {question.accepted_answers.length > 0 && (
        <Block label="Jawaban alternatif">
          <MathText text={question.accepted_answers.join(", ")} />
        </Block>
      )}
      {question.rubric && (
        <Block label="Rubrik">
          <MathText text={question.rubric} />
        </Block>
      )}
      {question.keywords.length > 0 && (
        <Block label="Kata kunci">
          <KeywordList keywords={question.keywords} />
        </Block>
      )}
    </div>
  )
}

export default function AnswerCard({
  answer,
  action,
  footer,
}: {
  answer: AnsweredQuestion
  action?: ReactNode
  footer?: ReactNode
}) {
  const { question } = answer
  const full = answer.score !== null && Number(answer.score) >= Number(question.points)
  const zero = answer.score !== null && Number(answer.score) === 0
  return (
    <article className="space-y-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="type-item-title text-fg">Soal {question.position}</span>
        <Badge tone={QUESTION_TYPE_TONES[question.question_type]}>{QUESTION_TYPE_LABELS[question.question_type]}</Badge>
        <Badge tone={STATUS_TONES[answer.status]}>{ANSWER_STATUS_LABELS[answer.status]}</Badge>
        <span className="ml-auto inline-flex items-center gap-1 type-label text-fg tabular-nums">
          {full && <Check className="size-4 text-success-600" aria-hidden="true" />}
          {zero && <X className="size-4 text-danger-600" aria-hidden="true" />}
          {answer.score === null ? "–" : formatPoints(answer.score)} / {formatPoints(question.points)}
        </span>
        {action}
      </div>
      <p className="type-body-lg whitespace-pre-line text-fg">
        <MathText text={question.question_text} />
      </p>
      <StudentAnswer answer={answer} />
      {answer.method === "approximate" && (
        <p className="type-caption text-warning-700">
          Mendekati kunci ({typoCount(answer)} salah ketik atau susunan kata), nilai dikurangi {typoCount(answer) * 25}
          %.
        </p>
      )}
      {question.explanation && (
        <Block label="Pembahasan">
          <MathText text={question.explanation} />
        </Block>
      )}
      {answer.feedback && <Block label="Umpan balik dosen">{answer.feedback}</Block>}
      {footer}
    </article>
  )
}
