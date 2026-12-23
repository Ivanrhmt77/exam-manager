import { useState } from "react"
import { useNavigate, useParams } from "react-router"
import { Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { DetailList, Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { ActionMenu } from "@/shared/RowActions"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import MathText from "@/shared/MathText"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { formatDateTime } from "@/features/materials/materials"
import { questionsApi } from "@/features/questions/api"
import QuestionFormModal, { useQuestionSources } from "@/features/questions/QuestionFormModal"
import { Answer, QuestionBadges, Section as AnswerSection, SourceName } from "@/features/questions/QuestionMeta"
import { BLOOM_LABELS, SOURCE_LABELS, materialLabel, topicLabel } from "@/features/questions/questions"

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
    <Page>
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
          <PageHeader
            breadcrumbs={[{ label: "Bank Soal", to: bankPath }]}
            title="Detail soal"
            meta={<QuestionBadges question={question} />}
            actions={
              <>
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden="true" />
                  Edit
                </Button>
                <ActionMenu
                  label="Aksi lain untuk soal ini"
                  triggerLabel="Lainnya"
                  actions={[{ label: "Hapus soal", icon: Trash2, danger: true, onSelect: () => setDeleting(true) }]}
                />
              </>
            }
          />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <Section title="Soal dan jawaban">
              <div className="space-y-5">
                <p className="type-body-lg whitespace-pre-line text-fg">
                  <MathText text={question.question_text} />
                </p>
                <Answer question={question} />
                {question.explanation && (
                  <AnswerSection title="Pembahasan">
                    <MathText text={question.explanation} />
                  </AnswerSection>
                )}
              </div>
            </Section>
            <Section title="Informasi">
              <DetailList
                columns={2}
                items={[
                  { label: "Topik", value: <SourceName label={topicLabel(question)} />, wide: true },
                  { label: "Materi acuan", value: <SourceName label={materialLabel(question)} />, wide: true },
                  { label: "Level Bloom", value: question.bloom_level ? BLOOM_LABELS[question.bloom_level] : "-" },
                  { label: "Sumber", value: SOURCE_LABELS[question.source] },
                  { label: "Dibuat", value: formatDateTime(question.created_at), wide: true },
                  { label: "Diperbarui", value: formatDateTime(question.updated_at), wide: true },
                ]}
              />
            </Section>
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
            title="Hapus soal?"
            description="Soal ini dihapus dari bank soal."
            consequences={[
              "Soal dikeluarkan dari semua paket soal yang memuatnya.",
              "Ujian yang sudah dibuat tetap menyimpan salinannya.",
            ]}
            confirmLabel="Hapus soal"
            onConfirm={remove}
            onClose={() => setDeleting(false)}
          />
        </>
      )}
    </Page>
  )
}
