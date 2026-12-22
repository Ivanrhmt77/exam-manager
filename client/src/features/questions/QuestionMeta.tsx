import type { ReactNode } from "react"
import { CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import Badge from "@/shared/Badge"
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_TONES,
  optionLetter,
  trueFalseLabel,
  type Keyword,
  type Question,
  type QuestionType,
  type SourceLabel,
} from "@/features/questions/questions"
import MathText from "@/shared/MathText"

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
  if (!label) return <span className="text-fg-subtle">-</span>
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span>{label.name}</span>
      {label.note && <Badge tone="warning">{label.note}</Badge>}
    </span>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="type-label text-fg-secondary">{title}</h3>
      <div className="mt-1.5 type-body whitespace-pre-line text-fg">{children}</div>
    </section>
  )
}

type AnswerContent = {
  question_type: QuestionType
  options: { content: string; is_correct: boolean }[]
  answer_key: string | null
  accepted_answers?: string[]
  keywords?: Keyword[]
  rubric: string | null
}

export function KeywordList({ keywords }: { keywords: Keyword[] }) {
  return (
    <ul className="list-inside list-disc">
      {keywords.map((item) => (
        <li key={item.keyword}>
          {item.keyword}
          {item.synonyms.length > 0 && <span className="text-fg-muted"> ({item.synonyms.join(", ")})</span>}
        </li>
      ))}
    </ul>
  )
}

export function Answer({ question }: { question: AnswerContent }) {
  if (question.question_type === "multiple_choice") {
    return (
      <ol className="space-y-2">
        {question.options.map((option, index) => (
          <li
            key={index}
            className={cn(
              "flex items-start gap-3 rounded-lg border px-3 py-2",
              option.is_correct ? "border-success-200 bg-success-50" : "border-line",
            )}
          >
            <span className="type-label text-fg-muted">{optionLetter(index)}.</span>
            <span className="min-w-0 flex-1 type-body whitespace-pre-line text-fg">
              <MathText text={option.content} />
            </span>
            {option.is_correct && (
              <span className="inline-flex items-center gap-1 type-label-sm text-success-700">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Kunci
              </span>
            )}
          </li>
        ))}
      </ol>
    )
  }
  if (question.question_type === "true_false")
    return <Section title="Kunci jawaban">{trueFalseLabel(question.answer_key)}</Section>
  if (question.question_type === "short_answer") {
    return (
      <>
        <Section title="Kunci jawaban">{question.answer_key && <MathText text={question.answer_key} />}</Section>
        {question.accepted_answers && question.accepted_answers.length > 0 && (
          <Section title="Jawaban alternatif">
            <ul className="list-inside list-disc">
              {question.accepted_answers.map((answer) => (
                <li key={answer}>
                  <MathText text={answer} />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </>
    )
  }
  return (
    <>
      <Section title="Jawaban model">
        {question.answer_key ? (
          <MathText text={question.answer_key} />
        ) : (
          <span className="text-fg-subtle">Tidak diisi</span>
        )}
      </Section>
      <Section title="Rubrik penilaian">
        {question.rubric ? <MathText text={question.rubric} /> : <span className="text-fg-subtle">Tidak diisi</span>}
      </Section>
      <Section title="Kata kunci">
        {question.keywords && question.keywords.length > 0 ? (
          <KeywordList keywords={question.keywords} />
        ) : (
          <span className="text-fg-subtle">Tidak diisi (AI menilai tanpa kata kunci)</span>
        )}
      </Section>
    </>
  )
}
