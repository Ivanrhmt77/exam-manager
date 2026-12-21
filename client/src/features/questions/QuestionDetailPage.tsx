import { useState, type ReactNode } from "react"
import { useNavigate, useParams } from "react-router"
import { Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import BackLink from "@/shared/BackLink"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { formatDateTime } from "@/features/materials/materials"
import { questionsApi } from "@/features/questions/api"
import QuestionFormModal, { useQuestionSources } from "@/features/questions/QuestionFormModal"
import { Answer, QuestionBadges, Section, SourceName } from "@/features/questions/QuestionMeta"
import {
  BLOOM_LABELS,
  SOURCE_LABELS,
  materialLabel,
  topicLabel,
} from "@/features/questions/questions"
import MathText from "@/shared/MathText"

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="type-label-md text-neutral-500">{label}</dt>
      <dd className="mt-1 type-body-md break-words text-neutral-900">{children}</dd>
    </div>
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
              <p className="type-body-lg whitespace-pre-line text-neutral-900"><MathText text={question.question_text} /></p>
              <Answer question={question} />
              {question.explanation && <Section title="Pembahasan"><MathText text={question.explanation} /></Section>}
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
            description="Soal ini akan dihapus permanen dari bank soal dan dikeluarkan dari paket soal yang memuatnya. Ujian yang sudah dibuat tetap menyimpan salinannya. Tindakan ini tidak dapat dibatalkan."
            confirmLabel="Hapus"
            onConfirm={remove}
            onClose={() => setDeleting(false)}
          />
        </>
      )}
    </div>
  )
}
