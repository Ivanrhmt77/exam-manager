import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { materialsApi } from "@/features/materials/api"
import TopicModeFields, { type TopicMode } from "@/features/materials/TopicModeFields"
import { currentTopicNames, validateTopicNames, type Material, type MaterialTopic } from "@/features/materials/materials"

type ReorganizeTopicsModalProps = {
  open: boolean
  material: Material
  parts: MaterialTopic[]
  questionCount: number
  onClose: () => void
  onDone: () => void
}

export default function ReorganizeTopicsModal({ open, material, parts, questionCount, onClose, onDone }: ReorganizeTopicsModalProps) {
  const [mode, setMode] = useState<TopicMode>("manual")
  const [names, setNames] = useState<string[]>([""])
  const [nameErrors, setNameErrors] = useState<(string | null)[]>([])
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const current = currentTopicNames(parts, material.manual_topics)
    setMode("manual")
    setNames(current.length > 0 ? current : [""])
    setNameErrors([])
    setConfirming(false)
    setError(null)
  }, [open, material, parts])

  const review = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = mode === "manual" ? validateTopicNames(names) : []
    setNameErrors(found)
    if (!found.some(Boolean)) setConfirming(true)
  }

  const submit = async () => {
    setSaving(true)
    setError(null)
    try {
      await materialsApi.reprocess(material.id, mode === "manual" ? names : null)
      onDone()
    } catch (err) {
      setError(getApiErrorMessage(err))
      setConfirming(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title="Atur ulang topik"
      description="Ubah daftar topik untuk mengubah pembagian topik materi ini. Untuk mengganti nama atau menggabungkan topik, gunakan halaman Topik."
      size="lg"
    >
      {confirming ? (
        <>
          <ModalBody>
            {error && <Alert variant="error">{error}</Alert>}
            <div className="type-body-md text-neutral-600">
              <p>
                Materi <strong>{material.title}</strong> akan diproses ulang
                {mode === "manual" ? ` dengan ${names.length} topik dari daftar Anda` : " dengan pembagian topik otomatis"}.
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5">
                <li>Topik dan potongan teks (chunk) materi ini dibuat ulang untuk seluruh materi.</li>
                <li>Riwayat pemakaian chunk materi ini kembali ke 0.</li>
                <li>Topik lama yang tidak lagi ada di materi mana pun tetap tersimpan dan dapat dihapus di halaman Topik.</li>
                {questionCount > 0 && (
                  <li>
                    {questionCount} soal di bank soal pada topik materi ini tetap ada; soal pada topik yang tidak lagi ada di
                    materi mana pun diberi tanda.
                  </li>
                )}
                <li>Materi lain tidak berubah.</li>
              </ul>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)} disabled={saving}>
              Kembali
            </Button>
            <Button type="button" onClick={submit} disabled={saving}>
              {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              Proses ulang
            </Button>
          </ModalFooter>
        </>
      ) : (
        <form onSubmit={review} noValidate>
          <ModalBody>
            {error && <Alert variant="error">{error}</Alert>}
            <TopicModeFields
              idPrefix="reorganize"
              mode={mode}
              names={names}
              errors={nameErrors}
              onModeChange={setMode}
              onNamesChange={(next) => {
                setNames(next)
                setNameErrors([])
              }}
            />
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit">Lanjutkan</Button>
          </ModalFooter>
        </form>
      )}
    </Modal>
  )
}
