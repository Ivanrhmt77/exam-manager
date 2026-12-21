import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Clock, Loader2, Maximize, Send } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useCurrentUser } from "@/lib/auth"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import { cn } from "@/lib/utils"
import Alert from "@/shared/Alert"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { QUESTION_TYPE_LABELS } from "@/features/questions/questions"
import { formatPoints } from "@/features/question-sets/questionSets"
import { studentApi } from "@/features/student/api"
import { useExamGuard } from "@/features/student/useExamGuard"
import {
  formatRemaining,
  isAnswered,
  remainingMs,
  type AnswerInput,
  type Attempt,
  type AttemptQuestion,
} from "@/features/student/studentExams"
import MathText from "@/shared/MathText"

type SaveState = "saved" | "saving" | "error"

const OPTION_LETTERS = "ABCDEFGHIJ"
const TEXT_DELAY_MS = 800

function AnswerField({
  question,
  disabled,
  onChange,
}: {
  question: AttemptQuestion
  disabled: boolean
  onChange: (input: AnswerInput, immediate: boolean) => void
}) {
  if (question.question_type === "multiple_choice")
    return (
      <div className="space-y-2" role="radiogroup">
        {question.options.map((option, index) => {
          const position = index + 1
          const checked = question.selected_position === position
          return (
            <label
              key={position}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3",
                checked ? "border-primary-500 bg-primary-50" : "border-neutral-200 hover:bg-neutral-50",
              )}
            >
              <input
                type="radio"
                name={`q-${question.id}`}
                className="mt-1 size-4 accent-primary-600"
                checked={checked}
                disabled={disabled}
                onChange={() => onChange({ selected_position: position, answer_text: null }, true)}
              />
              <span className="type-label-lg text-neutral-500">{OPTION_LETTERS[index]}.</span>
              <span className="type-body-md whitespace-pre-line text-neutral-900"><MathText text={option} /></span>
            </label>
          )
        })}
      </div>
    )
  if (question.question_type === "true_false")
    return (
      <div className="flex gap-3" role="radiogroup">
        {[
          ["true", "Benar"],
          ["false", "Salah"],
        ].map(([value, label]) => {
          const checked = question.answer_text === value
          return (
            <label
              key={value}
              className={cn(
                "flex flex-1 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3",
                checked ? "border-primary-500 bg-primary-50" : "border-neutral-200 hover:bg-neutral-50",
              )}
            >
              <input
                type="radio"
                name={`q-${question.id}`}
                className="size-4 accent-primary-600"
                checked={checked}
                disabled={disabled}
                onChange={() => onChange({ selected_position: null, answer_text: value }, true)}
              />
              <span className="type-label-lg text-neutral-900">{label}</span>
            </label>
          )
        })}
      </div>
    )
  const short = question.question_type === "short_answer"
  return (
    <textarea
      aria-label="Jawaban"
      className="w-full rounded-lg border border-neutral-300 px-3 py-2 type-body-md text-neutral-900 select-text focus-visible:border-primary-500 focus-visible:ring-2 focus-visible:ring-primary-500/30 focus-visible:outline-none"
      rows={short ? 2 : 10}
      maxLength={short ? 500 : 10000}
      spellCheck={false}
      autoComplete="off"
      value={question.answer_text ?? ""}
      disabled={disabled}
      placeholder={short ? "Tulis jawaban singkat" : "Tulis jawaban Anda"}
      onChange={(event) => onChange({ selected_position: null, answer_text: event.target.value || null }, false)}
    />
  )
}

function Gate({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/95 p-6">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 text-center">
        <h2 className="type-title-lg text-neutral-900">{title}</h2>
        {children}
      </div>
    </div>
  )
}

export default function ExamRoomPage() {
  const { examId = "" } = useParams()
  const navigate = useNavigate()
  const user = useCurrentUser()
  const { data, error, loading } = useAsync(() => studentApi.attempt(examId), [examId])
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [offset, setOffset] = useState(0)
  const [index, setIndex] = useState(0)
  const [saves, setSaves] = useState<Record<string, SaveState>>({})
  const [violations, setViolations] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [finished, setFinished] = useState(false)
  const [enterError, setEnterError] = useState<string | null>(null)
  const timers = useRef(new Map<string, number>())
  const pending = useRef(new Map<string, AnswerInput>())
  const now = useNow(1_000)

  useEffect(() => {
    if (!data) return
    setAttempt(data)
    setViolations(data.violation_count)
    setOffset(new Date(data.server_time).getTime() - Date.now())
  }, [data])

  const recordViolation = useCallback(() => {
    if (!data) return
    studentApi
      .violation(data.id)
      .then((result) => setViolations(result.violation_count))
      .catch(() => undefined)
  }, [data])

  const guard = useExamGuard(Boolean(data) && !finished, data?.nature !== "open", recordViolation)

  const send = useCallback(
    async (questionId: string) => {
      const input = pending.current.get(questionId)
      if (!attempt || !input) return
      pending.current.delete(questionId)
      setSaves((current) => ({ ...current, [questionId]: "saving" }))
      try {
        await studentApi.saveAnswer(attempt.id, questionId, input)
        setSaves((current) => ({ ...current, [questionId]: pending.current.has(questionId) ? "saving" : "saved" }))
      } catch {
        pending.current.set(questionId, pending.current.get(questionId) ?? input)
        setSaves((current) => ({ ...current, [questionId]: "error" }))
      }
    },
    [attempt],
  )

  const flush = useCallback(async () => {
    for (const timer of timers.current.values()) window.clearTimeout(timer)
    timers.current.clear()
    await Promise.all([...pending.current.keys()].map((id) => send(id)))
  }, [send])

  const change = (question: AttemptQuestion, input: AnswerInput, immediate: boolean) => {
    setAttempt((current) =>
      current && {
        ...current,
        questions: current.questions.map((item) => (item.id === question.id ? { ...item, ...input } : item)),
      },
    )
    pending.current.set(question.id, input)
    setSaves((current) => ({ ...current, [question.id]: "saving" }))
    window.clearTimeout(timers.current.get(question.id))
    if (immediate) void send(question.id)
    else timers.current.set(question.id, window.setTimeout(() => void send(question.id), TEXT_DELAY_MS))
  }

  const leave = useCallback(async () => {
    setFinished(true)
    await guard.finish()
    navigate(`/student/exams/${examId}`, { replace: true })
  }, [guard, navigate, examId])

  const submit = async () => {
    if (!attempt) return
    await flush()
    await studentApi.submit(attempt.id)
    await leave()
  }

  const remaining = attempt ? remainingMs(attempt.deadline_at, offset, now.getTime()) : null
  const timeUp = remaining === 0

  useEffect(() => {
    if (!timeUp || !attempt || finished) return
    void flush()
      .then(() => studentApi.submit(attempt.id))
      .catch(() => undefined)
      .finally(() => void leave())
  }, [timeUp, attempt, finished, flush, leave])

  if (!attempt) {
    if (error && !loading)
      return (
        <Gate title="Ruang ujian tidak tersedia">
          <p className="type-body-md text-neutral-600">{getApiErrorMessage(error)}</p>
          <Link to={`/student/exams/${examId}`} className={buttonVariants({ variant: "outline" })}>
            Kembali ke detail ujian
          </Link>
        </Gate>
      )
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-neutral-400" aria-label="Memuat ujian" />
      </div>
    )
  }

  const question = attempt.questions[index]
  const answered = attempt.questions.filter(isAnswered).length
  const unsaved = Object.values(saves).some((state) => state !== "saved")
  const failed = Object.values(saves).includes("error")
  const enter = async () => {
    setEnterError(null)
    try {
      await guard.enter()
    } catch {
      setEnterError("Browser menolak layar penuh. Izinkan layar penuh lalu coba lagi.")
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50 select-none print:hidden">
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-6 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate type-title-md text-neutral-900">{attempt.exam_title}</p>
            <p className="truncate type-body-sm text-neutral-500">
              {attempt.course_name} · {user.name}
            </p>
          </div>
          <span className="type-body-sm text-neutral-500" aria-live="polite">
            {failed ? (
              <span className="text-danger-600">Gagal menyimpan, mencoba lagi saat jawaban diubah</span>
            ) : unsaved ? (
              "Menyimpan…"
            ) : (
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="size-4 text-success-600" aria-hidden="true" />
                Tersimpan
              </span>
            )}
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 type-label-lg tabular-nums",
              remaining !== null && remaining < 5 * 60_000 ? "bg-danger-50 text-danger-700" : "bg-neutral-100 text-neutral-900",
            )}
            aria-label="Sisa waktu"
          >
            <Clock className="size-4" aria-hidden="true" />
            {formatRemaining(remaining ?? 0)}
          </span>
          <Button onClick={() => setConfirming(true)} disabled={finished}>
            <Send aria-hidden="true" />
            Kumpulkan
          </Button>
        </div>
      </header>
      {!guard.locked && (
        <main className="mx-auto grid max-w-6xl gap-5 px-6 py-6 lg:grid-cols-[1fr_16rem]">
          <section className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6">
            <div className="flex flex-wrap items-center gap-2 type-body-sm text-neutral-500">
              <span className="type-title-md text-neutral-900">Soal {question.position}</span>
              <span>· {QUESTION_TYPE_LABELS[question.question_type]}</span>
              <span>· Bobot {formatPoints(question.points)}</span>
            </div>
            <p className="type-body-lg whitespace-pre-line text-neutral-900"><MathText text={question.question_text} /></p>
            <AnswerField question={question} disabled={finished} onChange={(input, immediate) => change(question, input, immediate)} />
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setIndex(index - 1)} disabled={index === 0}>
                <ChevronLeft aria-hidden="true" />
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                onClick={() => setIndex(index + 1)}
                disabled={index === attempt.questions.length - 1}
              >
                Berikutnya
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </section>
          <aside className="space-y-3 self-start rounded-xl border border-neutral-200 bg-white p-4">
            <p className="type-label-lg text-neutral-900">
              Terjawab {answered} dari {attempt.questions.length}
            </p>
            <div className="grid grid-cols-5 gap-2">
              {attempt.questions.map((item, itemIndex) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIndex(itemIndex)}
                  aria-label={`Soal ${item.position}${isAnswered(item) ? ", terjawab" : ""}`}
                  aria-current={itemIndex === index}
                  className={cn(
                    "h-9 rounded-md border type-label-md tabular-nums",
                    itemIndex === index && "ring-2 ring-primary-500",
                    isAnswered(item)
                      ? "border-primary-600 bg-primary-600 text-white"
                      : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50",
                  )}
                >
                  {item.position}
                </button>
              ))}
            </div>
            {attempt.nature === "open" && (
              <p className="type-body-sm text-neutral-500">
                Ujian terbuka: Anda boleh membuka materi di tab atau aplikasi lain.
              </p>
            )}
            {attempt.nature === "closed" && violations > 0 && (
              <p className="flex items-start gap-1.5 type-body-sm text-warning-700">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Tercatat {violations} kali keluar dari layar ujian.
              </p>
            )}
          </aside>
        </main>
      )}
      {!guard.supported ? (
        <Gate title="Layar penuh tidak didukung">
          <p className="type-body-md text-neutral-600">
            Browser ini tidak mendukung mode layar penuh. Kerjakan ujian dari komputer atau laptop dengan Chrome, Edge,
            atau Firefox.
          </p>
        </Gate>
      ) : (
        guard.locked &&
        !finished && (
          <Gate title={guard.entered ? "Kembali ke layar ujian" : "Masuk layar penuh"}>
            <p className="type-body-md text-neutral-600">
              {guard.entered
                ? "Anda keluar dari layar penuh atau berpindah ke jendela lain. Soal disembunyikan dan kejadian ini dicatat untuk dosen. Waktu tetap berjalan."
                : "Ujian dikerjakan dalam layar penuh. Tekan tombol di bawah untuk melanjutkan. Keluar dari layar penuh, berpindah tab, atau membuka aplikasi lain akan menyembunyikan soal dan dicatat untuk dosen."}
            </p>
            <p className="type-label-lg text-neutral-900 tabular-nums">Sisa waktu {formatRemaining(remaining ?? 0)}</p>
            {enterError && <Alert variant="error">{enterError}</Alert>}
            <Button onClick={enter} className="w-full">
              <Maximize aria-hidden="true" />
              {guard.entered ? "Kembali ke layar penuh" : "Masuk layar penuh"}
            </Button>
          </Gate>
        )
      )}
      <ConfirmDialog
        open={confirming}
        title="Kumpulkan jawaban"
        tone="primary"
        description={
          answered < attempt.questions.length
            ? `Masih ada ${attempt.questions.length - answered} soal yang belum dijawab. Setelah dikumpulkan, jawaban tidak dapat diubah.`
            : "Semua soal sudah dijawab. Setelah dikumpulkan, jawaban tidak dapat diubah."
        }
        confirmLabel="Kumpulkan"
        onConfirm={submit}
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
