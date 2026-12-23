import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { generationApi } from "@/features/generation/api"
import { draftFromCandidate, type Candidate } from "@/features/generation/generation"
import { QuestionContentFields } from "@/features/questions/QuestionFields"
import {
  draftToInput,
  emptyDraft,
  validateDraft,
  type DraftErrors,
  type QuestionDraft,
  type QuestionType,
} from "@/features/questions/questions"

type CandidateFormModalProps = {
  candidate: Candidate | null
  questionType: QuestionType
  onClose: () => void
  onSaved: (candidate: Candidate) => void
}

export default function CandidateFormModal({ candidate, questionType, onClose, onSaved }: CandidateFormModalProps) {
  const [draft, setDraft] = useState<QuestionDraft>(emptyDraft)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!candidate) return
    setDraft(draftFromCandidate(candidate, questionType))
    setErrors({})
    setError(null)
  }, [candidate, questionType])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!candidate) return
    const found = validateDraft(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSaving(true)
    setError(null)
    try {
      const { question_text, answer_key, accepted_answers, explanation, rubric, keywords, options } =
        draftToInput(draft)
      onSaved(
        await generationApi.updateCandidate(candidate.id, {
          question_text,
          answer_key,
          accepted_answers,
          explanation,
          rubric,
          keywords,
          options,
        }),
      )
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={candidate !== null}
      onClose={() => !saving && onClose()}
      title={candidate ? `Edit soal nomor ${candidate.position}` : "Edit soal"}
      size="lg"
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <QuestionContentFields
            draft={draft}
            errors={errors}
            disabled={saving}
            onChange={(next) => {
              setDraft(next)
              setErrors({})
            }}
          />
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            Simpan perubahan
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
