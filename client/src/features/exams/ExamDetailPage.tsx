import { useEffect, useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { Download, EyeOff, Pencil, RefreshCw, Send, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import Alert from "@/shared/Alert"
import BackLink from "@/shared/BackLink"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel, PanelToolbar } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { formatPeriod } from "@/shared/academic"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS, QUESTION_TYPE_TONES } from "@/features/questions/questions"
import { formatPercent, formatPoints, parsePoints } from "@/features/question-sets/questionSets"
import { examsApi } from "@/features/exams/api"
import DownloadModal from "@/features/exams/DownloadModal"
import AnswerKeyOption from "@/features/exams/AnswerKeyOption"
import ExamFormModal from "@/features/exams/ExamFormModal"
import ExamParticipants from "@/features/exams/ExamParticipants"
import ExamStatusBadge from "@/features/exams/ExamStatusBadge"
import {
  EXAM_TYPE_LABELS,
  NATURE_LABELS,
  examStatus,
  formatSchedule,
  type Exam,
} from "@/features/exams/exams"
import MathText from "@/shared/MathText"

type Dialog = "edit" | "delete" | "download" | "sync" | "publish" | "unpublish" | null

const LOCKED_TITLE = "Ujian sudah dikerjakan mahasiswa"

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="type-label-md text-neutral-500">{label}</dt>
      <dd className="mt-1 type-body-md text-neutral-900">{children}</dd>
    </div>
  )
}

export default function ExamDetailPage() {
  const course = useCourse()
  const { examId = "" } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => examsApi.get(examId), [examId])
  const [exam, setExam] = useState<Exam | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [publishKey, setPublishKey] = useState(false)
  const now = useNow()
  const listPath = `/courses/${course.id}/exams`

  useEffect(() => {
    if (data) setExam(data)
  }, [data])

  if (!exam) {
    return (
      <div className="space-y-5 p-6">
        <BackLink to={listPath}>Ujian</BackLink>
        <Panel>
          {error && !loading ? <ErrorState error={error} onRetry={reload} /> : <LoadingRows rows={4} />}
        </Panel>
      </div>
    )
  }

  const total = parsePoints(exam.total_points)

  const saved = (message: string) => (next: Exam) => {
    setExam(next)
    setDialog(null)
    toast(message)
  }

  const sync = async () => {
    setExam(await examsApi.syncQuestions(exam.id))
    toast("Soal diambil ulang dari paket soal.")
  }

  const locked = exam.attempt_count > 0
  const published = exam.status === "published"

  const publish = async () => {
    setExam(await examsApi.publish(exam.id, publishKey))
    toast("Ujian diterbitkan untuk mahasiswa.")
  }

  const unpublish = async () => {
    setExam(await examsApi.unpublish(exam.id))
    toast("Terbit ujian dibatalkan.")
  }

  const remove = async () => {
    await examsApi.remove(exam.id)
    toast("Ujian dihapus.")
    navigate(listPath, { replace: true })
  }

  return (
    <div className="space-y-5 p-6">
      <BackLink to={listPath}>Ujian</BackLink>
      <PageHeader
        title={exam.title}
        description={`${EXAM_TYPE_LABELS[exam.exam_type]} · ${formatPeriod(exam.academic_year, exam.term)}`}
        actions={
          <>
            {published ? (
              <Button
                variant="outline"
                onClick={() => setDialog("unpublish")}
                disabled={locked}
                title={locked ? LOCKED_TITLE : undefined}
              >
                <EyeOff aria-hidden="true" />
                Batalkan terbit
              </Button>
            ) : (
              <Button
                onClick={() => {
                  setPublishKey(exam.show_answer_key)
                  setDialog("publish")
                }}
              >
                <Send aria-hidden="true" />
                Terbitkan
              </Button>
            )}
            <Button variant="outline" onClick={() => setDialog("download")}>
              <Download aria-hidden="true" />
              Unduh naskah
            </Button>
            <Button
              variant="outline"
              onClick={() => setDialog("edit")}
              disabled={locked}
              title={locked ? LOCKED_TITLE : undefined}
            >
              <Pencil aria-hidden="true" />
              Ubah informasi
            </Button>
            <Button
              variant="outline"
              onClick={() => setDialog("delete")}
              disabled={locked}
              title={locked ? LOCKED_TITLE : undefined}
              className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
            >
              <Trash2 aria-hidden="true" />
              Hapus
            </Button>
          </>
        }
      />
      {locked && (
        <Alert variant="info">
          Ujian sudah dikerjakan {exam.attempt_count} mahasiswa. Info, kelas, dan soal ujian dikunci agar jawaban dan
          nilai tetap utuh.
        </Alert>
      )}
      <Panel className="p-5">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Status">
            <ExamStatusBadge status={examStatus(exam, now)} />
          </Info>
          <Info label="Jadwal">{formatSchedule(exam)}</Info>
          <Info label="Durasi">{exam.duration_minutes} menit</Info>
          <Info label="Sifat">{NATURE_LABELS[exam.nature]}</Info>
          <Info label="Kunci dan pembahasan">
            {exam.show_answer_key ? "Ditampilkan setelah jadwal berakhir" : "Tidak ditampilkan"}
          </Info>
          <Info label="Kelas peserta">
            {exam.classes.length ? (
              exam.classes.map((cls) => cls.name).join(", ")
            ) : (
              <span className="text-neutral-400">Belum dipilih</span>
            )}
          </Info>
          {exam.instructions && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Info label="Catatan">
                <span className="whitespace-pre-line">{exam.instructions}</span>
              </Info>
            </div>
          )}
        </dl>
      </Panel>
      <ExamParticipants exam={exam} />
      <Panel>
        <PanelToolbar>
          <div>
            <p className="type-title-md text-neutral-900">Soal ujian</p>
            <p className="type-body-sm text-neutral-500">
              {exam.question_count} soal · total bobot {formatPoints(exam.total_points)} · dari paket{" "}
              {exam.question_set ? (
                <Link
                  to={`/courses/${course.id}/question-sets/${exam.question_set.id}`}
                  className="text-primary-700 hover:underline"
                >
                  {exam.question_set.title}
                </Link>
              ) : (
                <span className="text-neutral-400">(paket sudah dihapus)</span>
              )}
            </p>
          </div>
          <Button
            variant="outline"
            className="ml-auto"
            onClick={() => setDialog("sync")}
            disabled={!exam.question_set || locked}
            title={locked ? LOCKED_TITLE : exam.question_set ? undefined : "Paket soal asal sudah dihapus"}
          >
            <RefreshCw aria-hidden="true" />
            Ambil ulang dari paket soal
          </Button>
        </PanelToolbar>
        <p className="border-b border-neutral-100 px-4 py-2.5 type-body-sm text-neutral-500">
          Soal ini salinan paket saat ujian dibuat. Ubah soal, bobot, atau urutan di paket soal, lalu ambil ulang.
        </p>
        <ol className="divide-y divide-neutral-100">
          {exam.questions.map((question) => (
            <li key={question.id} className="flex items-start gap-3 px-4 py-3">
              <span className="w-7 shrink-0 pt-0.5 type-label-lg text-neutral-500 tabular-nums">{question.position}.</span>
              <div className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={QUESTION_TYPE_TONES[question.question_type]}>
                    {QUESTION_TYPE_LABELS[question.question_type]}
                  </Badge>
                  <Badge>{DIFFICULTY_LABELS[question.difficulty]}</Badge>
                  {!question.question_id && <Badge tone="warning">soal asal dihapus</Badge>}
                </span>
                <p className="mt-1.5 line-clamp-3 type-body-md whitespace-pre-line text-neutral-900">
                  <MathText text={question.question_text} />
                </p>
                <p className="mt-1 type-body-sm text-neutral-500">Topik: {question.topic_name ?? "-"}</p>
              </div>
              <span className="shrink-0 type-body-sm text-neutral-600 tabular-nums">
                {formatPoints(question.points)} ({formatPercent(parsePoints(question.points), total)})
              </span>
            </li>
          ))}
        </ol>
      </Panel>
      <ExamFormModal
        open={dialog === "edit"}
        courseId={course.id}
        exam={exam}
        onClose={() => setDialog(null)}
        onSaved={saved("Informasi ujian diperbarui.")}
      />
      <DownloadModal open={dialog === "download"} exam={exam} onClose={() => setDialog(null)} />
      <ConfirmDialog
        open={dialog === "publish"}
        title="Terbitkan ujian"
        tone="primary"
        description={
          <div className="space-y-3">
            <p>
              Ujian tampil untuk mahasiswa di kelas peserta dan dapat dikerjakan sesuai jadwal. Setelah ada mahasiswa yang
              mulai mengerjakan, info, kelas, soal, dan pilihan kunci jawaban tidak dapat diubah.
            </p>
            <AnswerKeyOption id="publish-answer-key" checked={publishKey} onChange={setPublishKey} />
          </div>
        }
        confirmLabel="Terbitkan"
        onConfirm={publish}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === "unpublish"}
        title="Batalkan terbit"
        tone="primary"
        description="Ujian disembunyikan kembali dari mahasiswa."
        confirmLabel="Batalkan terbit"
        onConfirm={unpublish}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === "sync"}
        title="Ambil ulang soal"
        tone="primary"
        description={`Soal ujian ini diganti dengan isi terbaru paket "${exam.question_set?.title ?? ""}" (soal, bobot, dan urutan).`}
        confirmLabel="Ambil ulang"
        onConfirm={sync}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        title="Hapus ujian"
        description={`Ujian "${exam.title}" beserta salinan soal dan kelas pesertanya akan dihapus permanen. Paket soal dan bank soal tidak ikut terhapus. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDialog(null)}
      />
    </div>
  )
}
