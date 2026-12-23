import { useEffect, useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import { materialsApi } from "@/features/materials/api"
import type { Material } from "@/features/materials/materials"
import { LIMITS } from "@/lib/limits"

type EditMaterialModalProps = {
  material: Material | null
  onClose: () => void
  onSaved: (material: Material) => void
}

export default function EditMaterialModal({ material, onClose, onSaved }: EditMaterialModalProps) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [titleError, setTitleError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!material) return
    setTitle(material.title)
    setDescription(material.description ?? "")
    setTitleError(undefined)
    setError(null)
  }, [material])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!material) return
    if (!title.trim()) {
      setTitleError("Judul wajib diisi.")
      return
    }
    setTitleError(undefined)
    setError(null)
    setSaving(true)
    try {
      onSaved(await materialsApi.update(material.id, { title: title.trim(), description: description.trim() || null }))
    } catch (err) {
      setError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={material !== null} onClose={() => !saving && onClose()} title="Edit materi">
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <FormField
            id="edit-material-title"
            label="Judul"
            required
            maxLength={255}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            error={titleError}
            disabled={saving}
          />
          <div className="flex flex-col gap-2">
            <Label htmlFor="edit-material-description" className="type-label text-fg">
              Deskripsi
            </Label>
            <textarea
              id="edit-material-description"
              maxLength={LIMITS.description}
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={saving}
              className="w-full rounded-md border border-input px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            />
          </div>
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
