import { useState } from "react"
import { Download, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { cn } from "@/lib/utils"
import Alert from "@/shared/Alert"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import PdfPreview from "@/shared/PdfPreview"
import { saveBlob } from "@/features/materials/materials"
import { examsApi } from "@/features/exams/api"
import { documentFilename, type DocumentFormat, type DocumentVersion, type Exam } from "@/features/exams/exams"

const VERSIONS: { value: DocumentVersion; label: string; description: string }[] = [
  { value: "questions", label: "Naskah soal", description: "Untuk dibagikan ke mahasiswa." },
  {
    value: "key",
    label: "Kunci jawaban",
    description: "Naskah beserta kunci, jawaban alternatif, rubrik, dan pembahasan.",
  },
]

type DownloadModalProps = {
  open: boolean
  exam: Exam
  onClose: () => void
}

export default function DownloadModal({ open, exam, onClose }: DownloadModalProps) {
  const [version, setVersion] = useState<DocumentVersion>("questions")
  const [downloading, setDownloading] = useState<DocumentFormat | null>(null)
  const [error, setError] = useState<string | null>(null)

  const download = async (format: DocumentFormat) => {
    setDownloading(format)
    setError(null)
    try {
      const data = await examsApi.document(exam.id, version, format)
      saveBlob(new Blob([data]), documentFilename(exam, version, format))
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setDownloading(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !downloading && onClose()}
      title="Download naskah ujian"
      description="Download DOCX bila naskah perlu disunting sebelum dicetak."
      size="lg"
    >
      <ModalBody>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Versi dokumen">
          {VERSIONS.map((item) => (
            <label
              key={item.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3",
                version === item.value ? "border-primary-500 bg-primary-50" : "border-line hover:bg-surface-muted",
              )}
            >
              <input
                type="radio"
                name="document-version"
                className="mt-1 accent-primary-600"
                checked={version === item.value}
                onChange={() => setVersion(item.value)}
                disabled={downloading !== null}
              />
              <span>
                <span className="block type-label text-fg">{item.label}</span>
                <span className="block type-caption text-fg-muted">{item.description}</span>
              </span>
            </label>
          ))}
        </div>
        {error && <Alert variant="error">{error}</Alert>}
        {open && (
          <div className="overflow-hidden rounded-lg border border-line">
            <PdfPreview
              load={() => examsApi.document(exam.id, version, "pdf")}
              reloadKey={`${exam.id}:${version}:${exam.updated_at}`}
              title={version === "key" ? "Preview kunci jawaban" : "Preview naskah soal"}
              unavailableDescription="Ujian tidak ditemukan."
            />
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={downloading !== null}>
          Tutup
        </Button>
        <Button variant="outline" onClick={() => download("docx")} disabled={downloading !== null}>
          {downloading === "docx" ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          Download DOCX
        </Button>
        <Button onClick={() => download("pdf")} disabled={downloading !== null}>
          {downloading === "pdf" ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          Download PDF
        </Button>
      </ModalFooter>
    </Modal>
  )
}
