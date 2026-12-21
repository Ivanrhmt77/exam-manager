import { useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { Maximize, PlayCircle } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { enterFullscreen, leaveFullscreen } from "@/features/student/useExamGuard"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import Alert from "@/shared/Alert"
import BackLink from "@/shared/BackLink"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { EXAM_TYPE_LABELS, NATURE_LABELS, formatGrade, formatSchedule, toGrade, wibTime } from "@/features/exams/exams"
import { formatPoints } from "@/features/question-sets/questionSets"
import { studentApi } from "@/features/student/api"
import { ActionBadge, AnswerKeyBadge, PhaseBadge } from "@/features/student/StudentExamTable"
import { examPhase, studentAction, type StudentExam } from "@/features/student/studentExams"

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="type-label-md text-neutral-500">{label}</dt>
      <dd className="mt-1 type-body-md text-neutral-900">{children}</dd>
    </div>
  )
}

function ActionPanel({
  exam,
  now,
  onStart,
  onResume,
}: {
  exam: StudentExam
  now: Date
  onStart: () => void
  onResume: () => void
}) {
  const action = studentAction(exam, now)
  if (action === "start")
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="type-body-md text-neutral-700">Ujian sedang dibuka. Anda hanya dapat mengerjakannya satu kali.</p>
        <Button onClick={onStart}>
          <PlayCircle aria-hidden="true" />
          Mulai ujian
        </Button>
      </div>
    )
  if (action === "resume")
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="type-body-md text-neutral-700">
          Anda sedang mengerjakan ujian ini. Batas waktu {wibTime(exam.attempt.deadline_at)}.
        </p>
        <Button onClick={onResume}>
          <Maximize aria-hidden="true" />
          Lanjutkan ujian
        </Button>
      </div>
    )
  if (action === "result")
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="type-label-md text-neutral-500">Nilai akhir</p>
          <p className="type-headline-md text-neutral-900 tabular-nums">
            {formatGrade(toGrade(exam.attempt.score ?? 0, exam.total_points))}
          </p>
          <p className="type-body-sm text-neutral-500">
            Skor {formatPoints(exam.attempt.score ?? "0")} dari {formatPoints(exam.total_points)}
          </p>
        </div>
        <div>
          <p className="type-label-md text-neutral-500">Kunci jawaban dan pembahasan</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <AnswerKeyBadge shown={exam.show_answer_key} available={exam.answer_key_available} />
            {exam.show_answer_key && !exam.answer_key_available && (
              <span className="type-body-sm text-neutral-500">Keluar {wibTime(exam.ends_at)}</span>
            )}
          </div>
        </div>
        <Link to={`/student/exams/${exam.id}/result`} className={buttonVariants({ variant: "outline" })}>
          Lihat hasil
        </Link>
      </div>
    )
  if (action === "waiting")
    return (
      <p className="type-body-md text-neutral-700">
        {exam.attempt.submitted_at
          ? `Jawaban dikumpulkan ${wibTime(exam.attempt.submitted_at)}. Nilai tampil otomatis setelah semua jawaban esai Anda selesai ditinjau dosen.`
          : "Waktu pengerjaan Anda sudah berakhir. Nilai tampil otomatis setelah semua jawaban esai Anda selesai ditinjau dosen."}
      </p>
    )
  if (action === "missed") return <p className="type-body-md text-neutral-700">Anda tidak mengerjakan ujian ini.</p>
  return <p className="type-body-md text-neutral-700">Ujian dibuka pada {wibTime(exam.starts_at)}.</p>
}

export default function StudentExamDetailPage() {
  const { examId = "" } = useParams()
  const navigate = useNavigate()
  const now = useNow(5_000)
  const { data: exam, error, loading, reload } = useAsync(() => studentApi.exam(examId), [examId])
  const [confirming, setConfirming] = useState(false)

  if (!exam)
    return (
      <div className="space-y-5 p-6">
        <BackLink to="/student/exams">Ujian</BackLink>
        <Panel>{error && !loading ? <ErrorState error={error} onRetry={reload} /> : <LoadingRows rows={4} />}</Panel>
      </div>
    )

  const attemptPath = `/student/exams/${exam.id}/attempt`
  const closed = exam.nature === "closed"

  const start = async () => {
    const fullscreen = closed ? enterFullscreen() : Promise.resolve()
    try {
      await studentApi.start(exam.id)
    } catch (err) {
      await fullscreen
      await leaveFullscreen()
      throw err
    }
    await fullscreen
    navigate(attemptPath)
  }

  const resume = () => {
    if (closed) void enterFullscreen().then(() => navigate(attemptPath))
    else navigate(attemptPath)
  }

  return (
    <div className="space-y-5 p-6">
      <BackLink to="/student/exams">Ujian</BackLink>
      <PageHeader
        title={exam.title}
        description={`${EXAM_TYPE_LABELS[exam.exam_type]} · ${exam.course.code} ${exam.course.name}`}
        actions={
          <span className="flex gap-2">
            <PhaseBadge phase={examPhase(exam, now)} />
            <ActionBadge exam={exam} action={studentAction(exam, now)} />
          </span>
        }
      />
      <Panel className="p-5">
        <ActionPanel exam={exam} now={now} onStart={() => setConfirming(true)} onResume={resume} />
      </Panel>
      <Panel className="p-5">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Jadwal">{formatSchedule(exam)}</Info>
          <Info label="Durasi">{exam.duration_minutes} menit</Info>
          <Info label="Sifat">{NATURE_LABELS[exam.nature]}</Info>
          <Info label="Dosen">{exam.lecturer_name}</Info>
          <Info label="Kelas">{exam.class_names.join(", ")}</Info>
          <Info label="Jumlah soal">{exam.question_count} soal</Info>
          <Info label="Total bobot">{formatPoints(exam.total_points)}</Info>
          {exam.instructions && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Info label="Catatan">
                <span className="whitespace-pre-line">{exam.instructions}</span>
              </Info>
            </div>
          )}
        </dl>
      </Panel>
      <ConfirmDialog
        open={confirming}
        title="Mulai ujian"
        tone="primary"
        description={
          <div className="space-y-3">
            <p>Waktu pengerjaan {exam.duration_minutes} menit mulai berjalan saat Anda menekan Mulai dan tidak dapat dihentikan.</p>
            {closed ? (
              <Alert variant="warning">
                Ujian langsung dibuka dalam layar penuh. Soal disembunyikan bila Anda keluar dari layar penuh, berpindah tab,
                atau membuka aplikasi lain, dan setiap kejadian dicatat untuk dosen. Teks soal tidak dapat disalin.
              </Alert>
            ) : (
              <Alert variant="info">
                Ujian bersifat terbuka: Anda boleh membuka materi di tab atau aplikasi lain. Teks soal tidak dapat disalin.
              </Alert>
            )}
            <p>Ujian hanya dapat dikerjakan satu kali.</p>
          </div>
        }
        confirmLabel="Mulai"
        onConfirm={start}
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
