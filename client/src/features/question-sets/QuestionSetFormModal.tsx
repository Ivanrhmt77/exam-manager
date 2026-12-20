import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { TextArea } from "@/features/questions/QuestionFields"
import { questionSetsApi } from "@/features/question-sets/api"
import type { QuestionSet } from "@/features/question-sets/questionSets"

type QuestionSetFormModalProps = {
  open: boolean
  courseId: string
  questionSet: QuestionSet | null
  onClose: () => void
  onSaved: (questionSet: QuestionSet) => void
}

export default function QuestionSetFormModal({ open, courseId, questionSet, onClose, onSaved }: QuestionSetFormModalProps) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [titleError, setTitleError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(questionSet?.title ?? "")
    setDescription(questionSet?.description ?? "")
    setTitleError(undefined)
    setError(null)
  }, [open, questionSet])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim()) {
      setTitleError("Judul wajib diisi.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const input = { title: title.trim(), description: description.trim() || null }
      onSaved(questionSet ? await questionSetsApi.update(questionSet.id, input) : await questionSetsApi.create(courseId, input))
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={questionSet ? "Ubah paket soal" : "Buat paket soal"}
      description="Paket soal adalah kumpulan soal dari bank soal yang dapat dipakai berulang untuk beberapa ujian."
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <FormField
            id="set-title"
            label="Judul"
            required
            maxLength={255}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setTitleError(undefined)
            }}
            error={titleError}
            placeholder="Mis. Paket UTS Basis Data A"
            disabled={saving}
          />
          <TextArea
            id="set-description"
            label="Deskripsi"
            value={description}
            onChange={setDescription}
            hint="Opsional, mis. cakupan bab atau catatan pemakaian."
            disabled={saving}
          />
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {questionSet ? "Simpan perubahan" : "Buat paket"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
