import { useEffect, useState, type FormEvent } from "react"
import { useParams } from "react-router"
import { Loader2, Pencil, RotateCcw, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import FormField from "@/shared/FormField"
import { Page } from "@/shared/Layout"
import { type Crumb } from "@/shared/PageHeader"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { TextArea } from "@/features/questions/QuestionFields"
import { formatPoints } from "@/features/question-sets/questionSets"
import { examsApi } from "@/features/exams/api"
import AnswerCard from "@/features/exams/AnswerCard"
import {
  aiPending,
  formatGrade,
  scoreError,
  toGrade,
  wibTime,
  type AnsweredQuestion,
  type AttemptReview,
} from "@/features/exams/exams"
import { LIMITS } from "@/lib/limits"

const POLL_MS = 4_000
const WAITING = ["needs_review", "failed"]

function AiSuggestion({ answer }: { answer: AnsweredQuestion }) {
  const ai = answer.ai
  if (!ai) return null
  if (aiPending(answer))
    return (
      <p className="inline-flex items-center gap-2 type-body text-fg-secondary">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Sedang dinilai AI…
      </p>
    )
  if (answer.status === "failed") return <Alert variant="error">Penilaian AI gagal: {ai.error_message}</Alert>
  if (ai.suggested_score === null) return null
  const details = [
    ai.llm_score !== null && `skor AI ${ai.llm_score}/5`,
    ai.keyword_score !== null &&
      `kata kunci ${formatPoints(ai.keyword_score)}/5${ai.matched_keywords.length ? ` (${ai.matched_keywords.join(", ")})` : ""}`,
  ].filter(Boolean)
  return (
    <div className="space-y-1 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3">
      <p className="inline-flex items-center gap-2 type-label text-violet-800">
        <Sparkles className="size-4" aria-hidden="true" />
        Usulan AI: {formatPoints(ai.suggested_score)} / {formatPoints(answer.question.points)}
        {details.length > 0 && <span className="type-caption text-violet-700">· {details.join(" · ")}</span>}
      </p>
      {ai.reason && <p className="type-body whitespace-pre-line text-fg">{ai.reason}</p>}
    </div>
  )
}

function GradeForm({
  answer,
  onSave,
  onCancel,
}: {
  answer: AnsweredQuestion
  onSave: (score: number, feedback: string | null) => Promise<void>
  onCancel?: () => void
}) {
  const essay = answer.question.question_type === "essay"
  const initialScore = answer.score ?? answer.ai?.suggested_score ?? ""
  const [score, setScore] = useState(initialScore)
  const [feedback, setFeedback] = useState(answer.feedback ?? "")
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setScore(initialScore)
    setFeedback(answer.feedback ?? "")
  }, [initialScore, answer.feedback])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = scoreError(String(score), answer.question.points)
    setFieldError(found)
    if (found) return
    setSaving(true)
    setError(null)
    try {
      await onSave(Number(String(score).replace(",", ".")), essay ? feedback.trim() || null : null)
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3 border-t border-line-subtle pt-4">
      {error && <Alert variant="error">{error}</Alert>}
      <div className={essay ? "grid gap-3 sm:grid-cols-[10rem_1fr]" : "max-w-40"}>
        <FormField
          id={`score-${answer.id}`}
          label={`Nilai (maks. ${formatPoints(answer.question.points)})`}
          inputMode="decimal"
          value={String(score)}
          onChange={(event) => {
            setScore(event.target.value)
            setFieldError(undefined)
          }}
          error={fieldError}
          disabled={saving}
        />
        {essay && (
          <TextArea
            id={`feedback-${answer.id}`}
            maxLength={LIMITS.feedback}
            label="Umpan balik"
            value={feedback}
            onChange={setFeedback}
            disabled={saving}
          />
        )}
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
        )}
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
          Simpan nilai
        </Button>
      </div>
    </form>
  )
}

export default function AttemptReviewPage() {
  const course = useCourse()
  const { examId = "", attemptId = "" } = useParams()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => examsApi.attempt(examId, attemptId), [examId, attemptId])
  const [review, setReview] = useState<AttemptReview | null>(null)
  const [onlyPending, setOnlyPending] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState<"accept" | "retry" | null>(null)
  const crumbs: Crumb[] = [
    { label: "Ujian", to: `/courses/${course.id}/exams` },
    { label: "Detail ujian", to: `/courses/${course.id}/exams/${examId}` },
  ]

  useEffect(() => {
    if (data) setReview(data)
  }, [data])

  const grading = review?.answers.some(aiPending) ?? false
  useEffect(() => {
    if (!grading) return
    const timer = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(timer)
  }, [grading, reload])

  if (!review)
    return (
      <Page>
        <PageHeader breadcrumbs={crumbs} title="Jawaban mahasiswa" />
        <Panel>{error && !loading ? <ErrorState error={error} onRetry={reload} /> : <LoadingRows rows={4} />}</Panel>
      </Page>
    )

  const waiting = review.answers.filter((answer) => WAITING.includes(answer.status))
  const shown = onlyPending ? waiting : review.answers
  const suggestions = review.answers.filter(
    (answer) => answer.status === "needs_review" && answer.ai?.suggested_score != null,
  ).length
  const failed = review.answers.filter((answer) => answer.status === "failed").length

  const run = async (kind: "accept" | "retry") => {
    setBusy(kind)
    try {
      if (kind === "accept") {
        setReview(await examsApi.acceptAi(examId, attemptId))
        toast(`${suggestions} usulan AI diterima.`)
      } else {
        setReview(await examsApi.retryAi(examId, attemptId))
        toast("Penilaian AI diulang.")
      }
    } catch (err) {
      toast(getApiErrorMessage(err), "error")
    } finally {
      setBusy(null)
    }
  }

  const save = (answer: AnsweredQuestion) => async (score: number, feedback: string | null) => {
    setReview(await examsApi.gradeAnswer(examId, attemptId, answer.id, { score, feedback }))
    setEditing(null)
    toast(`Nilai soal ${answer.question.position} disimpan.`)
  }

  return (
    <Page>
      <PageHeader
        breadcrumbs={crumbs}
        title={review.student.name}
        actions={
          review.submitted_at && (suggestions > 0 || failed > 0) ? (
            <>
              {failed > 0 && (
                <Button variant="outline" onClick={() => run("retry")} disabled={busy !== null}>
                  {busy === "retry" ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <RotateCcw aria-hidden="true" />
                  )}
                  Nilai ulang dengan AI ({failed})
                </Button>
              )}
              {suggestions > 0 && (
                <Button onClick={() => run("accept")} disabled={busy !== null}>
                  {busy === "accept" ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles aria-hidden="true" />
                  )}
                  Terima semua usulan AI ({suggestions})
                </Button>
              )}
            </>
          ) : undefined
        }
        meta={
          <span className="type-caption text-fg-muted">
            NRP {review.student.nrp ?? "-"} · Mulai {wibTime(review.started_at)} ·{" "}
            {review.submitted_at
              ? `Dikumpulkan ${wibTime(review.submitted_at)}`
              : `Batas ${wibTime(review.deadline_at)}`}
          </span>
        }
      />
      <Panel className="flex flex-wrap items-end gap-x-10 gap-y-4 p-5">
        <div>
          <p className="type-caption text-fg-muted">Nilai akhir</p>
          <p className="type-stat text-fg tabular-nums">
            {review.score === null ? "–" : formatGrade(toGrade(review.score, review.total_points))}
          </p>
        </div>
        <div>
          <p className="type-caption text-fg-muted">Skor</p>
          <p className="type-item-title text-fg tabular-nums">
            {review.score === null ? "–" : formatPoints(review.score)} / {formatPoints(review.total_points)}
          </p>
        </div>
        <div>
          <p className="type-caption text-fg-muted">Keluar layar ujian</p>
          <p
            className={
              review.violation_count > 0
                ? "type-item-title text-warning-700 tabular-nums"
                : "type-item-title text-fg tabular-nums"
            }
          >
            {review.violation_count} kali
          </p>
        </div>
        <label className="ml-auto flex items-center gap-2 type-body text-fg-secondary">
          <input
            type="checkbox"
            className="size-4 accent-primary-600"
            checked={onlyPending}
            onChange={(event) => setOnlyPending(event.target.checked)}
          />
          Hanya yang perlu di-review ({waiting.length})
        </label>
      </Panel>
      {!review.submitted_at && (
        <Alert variant="warning">Mahasiswa masih mengerjakan. Nilai dapat diisi setelah jawaban dikumpulkan.</Alert>
      )}
      <div className="space-y-4">
        {shown.map((answer) => {
          const scored = answer.score !== null
          const open = review.submitted_at !== null && (!scored || editing === answer.id)
          return (
            <AnswerCard
              key={answer.id}
              answer={answer}
              action={
                review.submitted_at && scored && !open ? (
                  <Button variant="outline" size="sm" onClick={() => setEditing(answer.id)}>
                    <Pencil aria-hidden="true" />
                    Edit
                  </Button>
                ) : undefined
              }
              footer={
                review.submitted_at && (answer.ai || open) ? (
                  <>
                    <AiSuggestion answer={answer} />
                    {open && (
                      <GradeForm
                        answer={answer}
                        onSave={save(answer)}
                        onCancel={scored ? () => setEditing(null) : undefined}
                      />
                    )}
                  </>
                ) : undefined
              }
            />
          )
        })}
        {shown.length === 0 && (
          <Panel className="p-5">
            <p className="type-body text-fg-secondary">Semua jawaban sudah dinilai.</p>
          </Panel>
        )}
      </div>
    </Page>
  )
}
