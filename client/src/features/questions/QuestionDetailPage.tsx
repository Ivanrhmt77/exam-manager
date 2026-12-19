import { useState, type ReactNode } from "react"
import { useNavigate, useParams } from "react-router"
import { CheckCircle2, Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import { cn } from "@/lib/utils"
import BackLink from "@/shared/BackLink"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { formatDateTime } from "@/features/materials/materials"
import { questionsApi } from "@/features/questions/api"
import QuestionFormModal, { useQuestionSources } from "@/features/questions/QuestionFormModal"
import { QuestionBadges, SourceName } from "@/features/questions/QuestionMeta"
import {
  BLOOM_LABELS,
  SOURCE_LABELS,
  materialLabel,
  optionLetter,
  topicLabel,
  trueFalseLabel,
  type Question,
} from "@/features/questions/questions"

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="type-label-md text-neutral-500">{title}</h2>
      <div className="mt-1.5 type-body-md whitespace-pre-line text-neutral-900">{children}</div>
    </section>
  )
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="type-label-md text-neutral-500">{label}</dt>
      <dd className="mt-1 type-body-md break-words text-neutral-900">{children}</dd>
    </div>
  )
}

function Answer({ question }: { question: Question }) {
  if (question.question_type === "multiple_choice") {
    return (
      <ol className="space-y-2">
        {question.options.map((option, index) => (
          <li
            key={option.id}
            className={cn(
              "flex items-start gap-3 rounded-lg border px-3 py-2",
              option.is_correct ? "border-success-200 bg-success-50" : "border-neutral-200",
            )}
          >
            <span className="type-label-lg text-neutral-500">{optionLetter(index)}.</span>
            <span className="min-w-0 flex-1 type-body-md whitespace-pre-line text-neutral-900">{option.content}</span>
            {option.is_correct && (
              <span className="inline-flex items-center gap-1 type-label-md text-success-700">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Kunci
              </span>
            )}
          </li>
        ))}
      </ol>
    )
  }
  if (question.question_type === "true_false") return <Section title="Kunci jawaban">{trueFalseLabel(question.answer_key)}</Section>
  if (question.question_type === "short_answer") return <Section title="Kunci jawaban">{question.answer_key}</Section>
  return (
    <>
      <Section title="Jawaban model">{question.answer_key ?? <span className="text-neutral-400">Tidak diisi</span>}</Section>
      <Section title="Rubrik penilaian">{question.rubric ?? <span className="text-neutral-400">Tidak diisi</span>}</Section>
    </>
  )
}

export default function QuestionDetailPage() {
  const course = useCourse()
  const { questionId = "" } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: question, error, loading, reload } = useAsync(() => questionsApi.get(questionId), [questionId])
  const sources = useQuestionSources(course.id)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const bankPath = `/courses/${course.id}/bank`

  const remove = async () => {
    await questionsApi.remove(questionId)
    toast("Soal dihapus.")
    navigate(bankPath)
  }

  return (
    <div className="space-y-5 p-6">
      <BackLink to={bankPath}>Bank Soal</BackLink>
      {loading && !question ? (
        <Panel>
          <LoadingRows rows={4} />
        </Panel>
      ) : error || !question ? (
        <Panel>
          <ErrorState error={error} onRetry={reload} />
        </Panel>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="type-headline-md text-neutral-900">Detail soal</h1>
              <div className="mt-2">
                <QuestionBadges question={question} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" />
                Ubah
              </Button>
              <Button
                variant="outline"
                onClick={() => setDeleting(true)}
                className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
              >
                <Trash2 aria-hidden="true" />
                Hapus
              </Button>
            </div>
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <Panel className="space-y-5 p-5">
              <p className="type-body-lg whitespace-pre-line text-neutral-900">{question.question_text}</p>
              <Answer question={question} />
              {question.explanation && <Section title="Pembahasan">{question.explanation}</Section>}
            </Panel>
            <Panel className="p-5">
              <dl className="space-y-4">
                <Info label="Topik">
                  <SourceName label={topicLabel(question)} />
                </Info>
                <Info label="Materi acuan">
                  <SourceName label={materialLabel(question)} />
                </Info>
                <Info label="Level Bloom">{question.bloom_level ? BLOOM_LABELS[question.bloom_level] : "-"}</Info>
                <Info label="Sumber">{SOURCE_LABELS[question.source]}</Info>
                <Info label="Dibuat">{formatDateTime(question.created_at)}</Info>
                <Info label="Diperbarui">{formatDateTime(question.updated_at)}</Info>
              </dl>
            </Panel>
          </div>
          <QuestionFormModal
            open={editing}
            courseId={course.id}
            question={question}
            topics={sources.topics}
            materials={sources.materials}
            onClose={() => setEditing(false)}
            onSaved={() => {
              setEditing(false)
              toast("Soal diperbarui.")
              reload()
            }}
          />
          <ConfirmDialog
            open={deleting}
            title="Hapus soal"
            description="Soal ini akan dihapus permanen dari bank soal. Tindakan ini tidak dapat dibatalkan."
            confirmLabel="Hapus"
            onConfirm={remove}
            onClose={() => setDeleting(false)}
          />
        </>
      )}
    </div>
  )
}
