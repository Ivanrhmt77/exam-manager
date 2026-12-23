import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { Download, EyeOff, Pencil, RefreshCw, Send, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import Alert from "@/shared/Alert"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { DetailList, Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { ActionMenu } from "@/shared/RowActions"
import { Panel } from "@/shared/Table"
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
import { EXAM_TYPE_LABELS, NATURE_LABELS, examStatus, formatSchedule, type Exam } from "@/features/exams/exams"
import MathText from "@/shared/MathText"

type Dialog = "edit" | "delete" | "download" | "sync" | "publish" | "unpublish" | null

const LOCKED_TITLE = "Ujian sudah dikerjakan mahasiswa"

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
      <Page>
        <PageHeader breadcrumbs={[{ label: "Ujian", to: listPath }]} title="Ujian" />
        <Panel>{error && !loading ? <ErrorState error={error} onRetry={reload} /> : <LoadingRows rows={4} />}</Panel>
      </Page>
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
    <Page>
      <PageHeader
        breadcrumbs={[{ label: "Ujian", to: listPath }]}
        title={exam.title}
        meta={
          <>
            <ExamStatusBadge status={examStatus(exam, now)} />
            <span className="type-caption text-fg-muted">
              {EXAM_TYPE_LABELS[exam.exam_type]} · {formatPeriod(exam.academic_year, exam.term)}
            </span>
          </>
        }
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
              Download naskah
            </Button>
            <Button
              variant="outline"
              onClick={() => setDialog("edit")}
              disabled={locked}
              title={locked ? LOCKED_TITLE : undefined}
            >
              <Pencil aria-hidden="true" />
              Edit
            </Button>
            <ActionMenu
              label="Aksi lain untuk ujian"
              triggerLabel="Lainnya"
              actions={[
                {
                  label: locked ? "Tidak dapat dihapus (sudah dikerjakan)" : "Hapus ujian",
                  icon: Trash2,
                  danger: true,
                  disabled: locked,
                  onSelect: () => setDialog("delete"),
                },
              ]}
            />
          </>
        }
      />
      {locked && (
        <Alert variant="info">
          Sudah dikerjakan {exam.attempt_count} mahasiswa. Informasi, kelas, dan soal ujian dikunci agar jawaban dan
          nilai tetap utuh.
        </Alert>
      )}
      <Section title="Informasi ujian">
        <DetailList
          columns={4}
          items={[
            { label: "Jadwal", value: formatSchedule(exam) },
            { label: "Durasi", value: `${exam.duration_minutes} menit` },
            { label: "Sifat", value: NATURE_LABELS[exam.nature] },
            {
              label: "Kunci dan pembahasan",
              value: exam.show_answer_key ? "Ditampilkan setelah ujian berakhir" : "Tidak ditampilkan",
            },
            {
              label: "Kelas peserta",
              value: exam.classes.length ? (
                exam.classes.map((cls) => cls.name).join(", ")
              ) : (
                <span className="text-fg-subtle">Belum dipilih</span>
              ),
              wide: true,
            },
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
      <ExamParticipants exam={exam} />
      <Section
        flush
        title="Soal ujian"
        description={
          <>
            {exam.question_count} soal · total bobot {formatPoints(exam.total_points)} · salinan dari paket{" "}
            {exam.question_set ? (
              <Link
                to={`/courses/${course.id}/question-sets/${exam.question_set.id}`}
                className="text-primary-700 hover:underline"
              >
                {exam.question_set.title}
              </Link>
            ) : (
              <span className="text-fg-subtle">(paket sudah dihapus)</span>
            )}
          </>
        }
        actions={
          <Button
            variant="outline"
            onClick={() => setDialog("sync")}
            disabled={!exam.question_set || locked}
            title={
              locked
                ? LOCKED_TITLE
                : exam.question_set
                  ? "Edit soal di paket soal, lalu ambil ulang di sini"
                  : "Paket soal asal sudah dihapus"
            }
          >
            <RefreshCw aria-hidden="true" />
            Ambil ulang dari paket
          </Button>
        }
      >
        <ol className="divide-y divide-line-subtle">
          {exam.questions.map((question) => (
            <li key={question.id} className="flex items-start gap-3 px-4 py-3">
              <span className="w-7 shrink-0 pt-0.5 type-label text-fg-muted tabular-nums">{question.position}.</span>
              <div className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={QUESTION_TYPE_TONES[question.question_type]}>
                    {QUESTION_TYPE_LABELS[question.question_type]}
                  </Badge>
                  <Badge>{DIFFICULTY_LABELS[question.difficulty]}</Badge>
                  {!question.question_id && <Badge tone="warning">soal asal dihapus</Badge>}
                </span>
                <p className="mt-1.5 line-clamp-3 type-body whitespace-pre-line text-fg">
                  <MathText text={question.question_text} />
                </p>
                <p className="mt-1 type-caption text-fg-muted">Topik: {question.topic_name ?? "-"}</p>
              </div>
              <span className="shrink-0 type-caption text-fg-secondary tabular-nums">
                {formatPoints(question.points)} ({formatPercent(parsePoints(question.points), total)})
              </span>
            </li>
          ))}
        </ol>
      </Section>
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
        title="Terbitkan ujian?"
        tone="primary"
        description={
          <div className="space-y-3">
            <p>
              Mahasiswa di kelas peserta dapat mengerjakan ujian sesuai jadwal. Setelah ada yang mulai mengerjakan,
              informasi, kelas, soal, dan pengaturan kunci jawaban tidak dapat diubah.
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
        title="Batalkan terbit ujian?"
        tone="primary"
        description="Ujian disembunyikan kembali dari mahasiswa."
        confirmLabel="Batalkan terbit"
        onConfirm={unpublish}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === "sync"}
        title="Ambil ulang soal dari paket?"
        tone="primary"
        description={`Soal ujian ini diganti dengan isi terbaru paket "${exam.question_set?.title ?? ""}" (soal, bobot, dan urutan).`}
        confirmLabel="Ambil ulang"
        onConfirm={sync}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        title="Hapus ujian?"
        description={exam.title}
        consequences={[
          "Salinan soal dan daftar kelas peserta ujian ikut terhapus.",
          "Paket soal dan bank soal tidak ikut terhapus.",
        ]}
        confirmLabel="Hapus ujian"
        onConfirm={remove}
        onClose={() => setDialog(null)}
      />
    </Page>
  )
}
