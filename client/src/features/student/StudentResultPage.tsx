import type { ReactNode } from "react"
import { useParams } from "react-router"
import { cn } from "@/lib/utils"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import Badge from "@/shared/Badge"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader, { type Crumb } from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { QUESTION_TYPE_LABELS, QUESTION_TYPE_TONES } from "@/features/questions/questions"
import { formatGrade, formatSchedule, toGrade, wibTime } from "@/features/exams/exams"
import { formatPoints } from "@/features/question-sets/questionSets"
import { studentApi } from "@/features/student/api"
import AnswerCard from "@/features/exams/AnswerCard"
import { AnswerKeyBadge, PhaseBadge } from "@/features/student/StudentExamTable"
import { examPhase, type ExamResult, type ResultAnswer } from "@/features/student/studentExams"
import MathText from "@/shared/MathText"

const OPTION_LETTERS = "ABCDEFGHIJ"
const EMPTY = <span className="text-fg-subtle">Tidak dijawab</span>

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="type-label text-fg-secondary">{label}</p>
      <div className="mt-1 type-body whitespace-pre-line text-fg">{children}</div>
    </div>
  )
}

function Answer({ answer }: { answer: ResultAnswer }) {
  if (answer.question_type === "multiple_choice")
    return (
      <ul className="space-y-1.5">
        {answer.options.map((option, index) => {
          const chosen = answer.selected_position === index + 1
          return (
            <li
              key={index}
              className={cn(
                "flex items-start gap-2 rounded-md border px-3 py-2",
                chosen ? "border-primary-300 bg-primary-50" : "border-line",
              )}
            >
              <span className="type-label text-fg-muted">{OPTION_LETTERS[index]}.</span>
              <span className="flex-1 type-body whitespace-pre-line text-fg">{option}</span>
              {chosen && <span className="type-label-sm text-primary-700">Jawaban Anda</span>}
            </li>
          )
        })}
      </ul>
    )
  if (answer.question_type === "true_false")
    return (
      <Block label="Jawaban Anda">
        {answer.answer_text === "true" ? "Benar" : answer.answer_text === "false" ? "Salah" : EMPTY}
      </Block>
    )
  return <Block label="Jawaban Anda">{answer.answer_text || EMPTY}</Block>
}

function ResultCard({ answer }: { answer: ResultAnswer }) {
  return (
    <article className="space-y-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="type-item-title text-fg">Soal {answer.position}</span>
        <Badge tone={QUESTION_TYPE_TONES[answer.question_type]}>{QUESTION_TYPE_LABELS[answer.question_type]}</Badge>
      </div>
      <p className="type-body-lg whitespace-pre-line text-fg">
        <MathText text={answer.question_text} />
      </p>
      <Answer answer={answer} />
    </article>
  )
}

function keyNote(result: ExamResult) {
  if (!result.show_answer_key) return "Dosen tidak membagikan kunci jawaban dan pembahasan."
  if (result.answer_key_available) return "Ditampilkan pada setiap soal di bawah."
  return `Tersedia setelah jadwal ujian berakhir, ${wibTime(result.ends_at)}.`
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="type-caption text-fg-muted">{label}</dt>
      <dd className="mt-1 space-y-1">{children}</dd>
    </div>
  )
}

export default function StudentResultPage() {
  const { examId = "" } = useParams()
  const { data, error, loading, reload } = useAsync(() => studentApi.result(examId), [examId])
  const now = useNow()
  const crumbs: Crumb[] = [
    { label: "Ujian", to: "/student/exams" },
    { label: "Detail ujian", to: `/student/exams/${examId}` },
  ]

  if (!data)
    return (
      <Page>
        <PageHeader breadcrumbs={crumbs} title="Hasil ujian" />
        <Panel>{error && !loading ? <ErrorState error={error} onRetry={reload} /> : <LoadingRows rows={4} />}</Panel>
      </Page>
    )

  return (
    <Page>
      <PageHeader
        breadcrumbs={crumbs}
        title={`Hasil ${data.title}`}
        meta={
          <span className="type-caption text-fg-muted">
            {data.course.code} · {data.course.name}
          </span>
        }
      />
      <Panel className="p-5">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Nilai akhir">
            <p className="type-stat text-fg tabular-nums">{formatGrade(toGrade(data.score, data.total_points))}</p>
            <p className="type-caption text-fg-muted tabular-nums">
              Skor {formatPoints(data.score)} / {formatPoints(data.total_points)}
            </p>
          </Stat>
          <Stat label="Status ujian">
            <PhaseBadge phase={examPhase(data, now)} />
            <p className="type-caption text-fg-muted">{formatSchedule(data)}</p>
          </Stat>
          <Stat label="Status pengerjaan">
            <Badge tone="success">Dikumpulkan</Badge>
            <p className="type-caption text-fg-muted">{wibTime(data.submitted_at)}</p>
          </Stat>
          <div className="sm:col-span-2">
            <Stat label="Kunci jawaban dan pembahasan">
              <AnswerKeyBadge shown={data.show_answer_key} available={data.answer_key_available} />
              <p className="type-caption text-fg-muted">{keyNote(data)}</p>
            </Stat>
          </div>
        </dl>
      </Panel>
      <div className="space-y-4">
        {data.answer_key_available
          ? data.answer_key.map((answer) => <AnswerCard key={answer.id} answer={answer} />)
          : data.answers.map((answer) => <ResultCard key={answer.id} answer={answer} />)}
      </div>
    </Page>
  )
}
