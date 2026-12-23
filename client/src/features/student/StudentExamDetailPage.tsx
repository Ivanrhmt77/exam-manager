import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { Maximize, PlayCircle } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { enterFullscreen, leaveFullscreen } from "@/features/student/useExamGuard"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import Alert from "@/shared/Alert"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { DetailList, Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { EXAM_TYPE_LABELS, NATURE_LABELS, formatGrade, formatSchedule, toGrade, wibTime } from "@/features/exams/exams"
import { formatPoints } from "@/features/question-sets/questionSets"
import { studentApi } from "@/features/student/api"
import { ActionBadge, AnswerKeyBadge, PhaseBadge } from "@/features/student/StudentExamTable"
import { examPhase, studentAction, type StudentExam } from "@/features/student/studentExams"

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
        <p className="type-body text-fg-secondary">Ujian sedang dibuka. Anda hanya dapat mengerjakannya satu kali.</p>
        <Button onClick={onStart}>
          <PlayCircle aria-hidden="true" />
          Mulai ujian
        </Button>
      </div>
    )
  if (action === "resume")
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="type-body text-fg-secondary">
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
          <p className="type-caption text-fg-muted">Nilai akhir</p>
          <p className="type-stat text-fg tabular-nums">
            {formatGrade(toGrade(exam.attempt.score ?? 0, exam.total_points))}
          </p>
          <p className="type-caption text-fg-muted">
            Skor {formatPoints(exam.attempt.score ?? "0")} dari {formatPoints(exam.total_points)}
          </p>
        </div>
        <div>
          <p className="type-caption text-fg-muted">Kunci jawaban dan pembahasan</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <AnswerKeyBadge shown={exam.show_answer_key} available={exam.answer_key_available} />
            {exam.show_answer_key && !exam.answer_key_available && (
              <span className="type-caption text-fg-muted">Tersedia {wibTime(exam.ends_at)}</span>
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
      <p className="type-body text-fg-secondary">
        {exam.attempt.submitted_at
          ? `Jawaban dikumpulkan ${wibTime(exam.attempt.submitted_at)}. Nilai tampil setelah dosen selesai me-review jawaban esai Anda.`
          : "Waktu pengerjaan sudah berakhir. Nilai tampil setelah dosen selesai me-review jawaban esai Anda."}
      </p>
    )
  if (action === "missed") return <p className="type-body text-fg-secondary">Anda tidak mengerjakan ujian ini.</p>
  return <p className="type-body text-fg-secondary">Ujian dibuka pada {wibTime(exam.starts_at)}.</p>
}

export default function StudentExamDetailPage() {
  const { examId = "" } = useParams()
  const navigate = useNavigate()
  const now = useNow(5_000)
  const { data: exam, error, loading, reload } = useAsync(() => studentApi.exam(examId), [examId])
  const [confirming, setConfirming] = useState(false)

  if (!exam)
    return (
      <Page>
        <PageHeader breadcrumbs={[{ label: "Ujian", to: "/student/exams" }]} title="Ujian" />
        <Panel>{error && !loading ? <ErrorState error={error} onRetry={reload} /> : <LoadingRows rows={4} />}</Panel>
      </Page>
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
    <Page>
      <PageHeader
        breadcrumbs={[{ label: "Ujian", to: "/student/exams" }]}
        title={exam.title}
        meta={
          <>
            <PhaseBadge phase={examPhase(exam, now)} />
            <ActionBadge exam={exam} action={studentAction(exam, now)} />
            <span className="type-caption text-fg-muted">
              {EXAM_TYPE_LABELS[exam.exam_type]} · {exam.course.code} {exam.course.name}
            </span>
          </>
        }
      />
      <Panel className="border-primary-200 bg-primary-50/40 p-5">
        <ActionPanel exam={exam} now={now} onStart={() => setConfirming(true)} onResume={resume} />
      </Panel>
      <Section title="Informasi ujian">
        <DetailList
          columns={4}
          items={[
            { label: "Jadwal", value: formatSchedule(exam) },
            { label: "Durasi", value: `${exam.duration_minutes} menit` },
            { label: "Sifat", value: NATURE_LABELS[exam.nature] },
            { label: "Soal", value: `${exam.question_count} soal · bobot ${formatPoints(exam.total_points)}` },
            { label: "Dosen", value: exam.lecturer_name },
            { label: "Kelas", value: exam.class_names.join(", ") },
            ...(exam.instructions
              ? [
                  {
                    label: "Catatan",
                    value: <span className="whitespace-pre-line">{exam.instructions}</span>,
                    wide: true,
                  },
                ]
              : []),
          ]}
        />
      </Section>
      <ConfirmDialog
        open={confirming}
        title="Mulai ujian sekarang?"
        tone="primary"
        description={
          <div className="space-y-3">
            <p>
              Waktu {exam.duration_minutes} menit mulai berjalan saat Anda menekan Mulai dan tidak dapat dihentikan.
              Ujian hanya dapat dikerjakan satu kali.
            </p>
            {closed ? (
              <Alert variant="warning">
                Ujian dibuka dalam layar penuh. Bila Anda keluar dari layar penuh, berpindah tab, atau membuka aplikasi
                lain, soal disembunyikan dan kejadian itu dicatat untuk dosen.
              </Alert>
            ) : (
              <Alert variant="info">Ujian bersifat terbuka: Anda boleh membuka materi di tab atau aplikasi lain.</Alert>
            )}
          </div>
        }
        confirmLabel="Mulai"
        onConfirm={start}
        onClose={() => setConfirming(false)}
      />
    </Page>
  )
}
