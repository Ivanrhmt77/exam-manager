import { useEffect, useState, type ChangeEvent, type FormEvent } from "react"
import { AlertCircle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { materialsApi } from "@/features/materials/api"
import TopicModeFields, { type TopicMode } from "@/features/materials/TopicModeFields"
import {
  ACCEPTED_EXTENSIONS,
  MAX_UPLOAD_MB,
  formatFileSize,
  titleFromFilename,
  validateMaterialFile,
  validateTopicNames,
  type Material,
} from "@/features/materials/materials"

type UploadMaterialModalProps = {
  open: boolean
  courseId: string
  onClose: () => void
  onUploaded: (material: Material) => void
}

export default function UploadMaterialModal({ open, courseId, onClose, onUploaded }: UploadMaterialModalProps) {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [mode, setMode] = useState<TopicMode>("auto")
  const [names, setNames] = useState<string[]>([""])
  const [nameErrors, setNameErrors] = useState<(string | null)[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)

  useEffect(() => {
    if (!open) return
    setFile(null)
    setTitle("")
    setDescription("")
    setMode("auto")
    setNames([""])
    setNameErrors([])
    setFileError(null)
    setError(null)
    setProgress(null)
  }, [open])

  const uploading = progress !== null

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0] ?? null
    setFile(chosen)
    setFileError(chosen ? validateMaterialFile(chosen) : null)
    if (chosen && !title.trim()) setTitle(titleFromFilename(chosen.name))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateMaterialFile(file)
    const topicErrors = mode === "manual" ? validateTopicNames(names) : []
    setFileError(found)
    setNameErrors(topicErrors)
    setError(null)
    if (found || !file || topicErrors.some(Boolean)) return
    setProgress(0)
    try {
      const manualTopics = mode === "manual" ? names : null
      const material = await materialsApi.upload(courseId, { file, title, description, manualTopics }, setProgress)
      onUploaded(material)
    } catch (err) {
      setError(getApiErrorMessage(err))
      setProgress(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !uploading && onClose()}
      title="Unggah materi"
      description={`PDF, DOCX, PPTX, atau TXT, maksimal ${MAX_UPLOAD_MB} MB. Materi diproses otomatis menjadi topik dan potongan teks setelah diunggah.`}
      size="lg"
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex flex-col gap-2">
            <Label htmlFor="material-file" className="type-label-md text-neutral-700">
              File materi
              <span className="text-danger-600" aria-hidden="true">*</span>
            </Label>
            <input
              id="material-file"
              type="file"
              accept={ACCEPTED_EXTENSIONS.join(",")}
              onChange={chooseFile}
              disabled={uploading}
              aria-invalid={Boolean(fileError)}
              aria-describedby={fileError ? "material-file-error" : undefined}
              className="w-full rounded-md border border-input px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-primary-50 file:px-3 file:py-1 file:type-label-md file:text-primary-700 disabled:opacity-50"
            />
            {fileError ? (
              <p id="material-file-error" className="flex items-center gap-1.5 type-body-sm text-danger-600">
                <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                {fileError}
              </p>
            ) : (
              file && <p className="type-body-sm text-neutral-500">{formatFileSize(file.size)}</p>
            )}
          </div>
          <FormField
            id="material-title"
            label="Judul"
            hint="Terisi otomatis dari nama file dan dapat diubah."
            maxLength={255}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={uploading}
          />
          <div className="flex flex-col gap-2">
            <Label htmlFor="material-description" className="type-label-md text-neutral-700">
              Deskripsi
            </Label>
            <textarea
              id="material-description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={uploading}
              className="w-full rounded-md border border-input px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            />
          </div>
          <TopicModeFields
            idPrefix="upload"
            mode={mode}
            names={names}
            errors={nameErrors}
            disabled={uploading}
            onModeChange={setMode}
            onNamesChange={(next) => {
              setNames(next)
              setNameErrors([])
            }}
          />
          {uploading && (
            <div className="flex flex-col gap-1.5" role="status">
              <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                <div className="h-full bg-primary-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="type-body-sm text-neutral-500">Mengunggah… {progress}%</p>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={uploading}>
            Batal
          </Button>
          <Button type="submit" disabled={uploading}>
            {uploading && <Loader2 className="animate-spin" aria-hidden="true" />}
            Unggah
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
