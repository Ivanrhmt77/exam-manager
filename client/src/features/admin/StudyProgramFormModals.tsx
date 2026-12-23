import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import SelectField from "@/shared/SelectField"
import { LEVEL_LABELS, toOptions, type Department, type StudyProgram, type StudyProgramLevel } from "@/shared/academic"
import { adminApi } from "@/features/admin/api"

type FormShellProps = {
  open: boolean
  title: string
  saving: boolean
  error: string | null
  submitLabel: string
  onClose: () => void
  onSubmit: () => void
  children: ReactNode
}

function FormShell({ open, title, saving, error, submitLabel, onClose, onSubmit, children }: FormShellProps) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit()
  }
  return (
    <Modal open={open} onClose={() => !saving && onClose()} title={title}>
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          {children}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {submitLabel}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

async function save<T>(
  setSaving: (value: boolean) => void,
  setError: (value: string | null) => void,
  request: () => Promise<T>,
  onSaved: (item: T) => void,
) {
  setSaving(true)
  setError(null)
  try {
    onSaved(await request())
  } catch (err) {
    setError(getApiErrorMessage(err))
  } finally {
    setSaving(false)
  }
}

type DepartmentFormModalProps = {
  open: boolean
  department: Department | null
  onClose: () => void
  onSaved: (department: Department, created: boolean) => void
}

export function DepartmentFormModal({ open, department, onClose, onSaved }: DepartmentFormModalProps) {
  const [code, setCode] = useState("")
  const [name, setName] = useState("")
  const [errors, setErrors] = useState<{ code?: string; name?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setCode(department?.code ?? "")
    setName(department?.name ?? "")
    setErrors({})
    setError(null)
  }, [open, department])

  const submit = () => {
    const found = {
      ...(code.trim() ? {} : { code: "Kode wajib diisi." }),
      ...(name.trim() ? {} : { name: "Nama wajib diisi." }),
    }
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const input = { code: code.trim(), name: name.trim() }
    save(
      setSaving,
      setError,
      () => (department ? adminApi.updateDepartment(department.id, input) : adminApi.createDepartment(input)),
      (saved) => onSaved(saved, !department),
    )
  }

  return (
    <FormShell
      open={open}
      title={department ? "Edit departemen" : "Tambah departemen"}
      saving={saving}
      error={error}
      submitLabel={department ? "Simpan perubahan" : "Tambah departemen"}
      onClose={onClose}
      onSubmit={submit}
    >
      <FormField
        id="department-code"
        label="Kode"
        required
        maxLength={20}
        placeholder="Contoh: DTIK"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        error={errors.code}
        disabled={saving}
      />
      <FormField
        id="department-name"
        label="Nama"
        required
        maxLength={255}
        placeholder="Contoh: Departemen Teknik Informatika dan Komputer"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
        disabled={saving}
      />
    </FormShell>
  )
}

type StudyProgramFormModalProps = {
  open: boolean
  program: StudyProgram | null
  departments: Department[]
  onClose: () => void
  onSaved: (program: StudyProgram, created: boolean) => void
}

export function StudyProgramFormModal({ open, program, departments, onClose, onSaved }: StudyProgramFormModalProps) {
  const [departmentId, setDepartmentId] = useState("")
  const [level, setLevel] = useState("")
  const [name, setName] = useState("")
  const [errors, setErrors] = useState<{ department?: string; level?: string; name?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setDepartmentId(program?.department.id ?? (departments.length === 1 ? departments[0].id : ""))
    setLevel(program?.level ?? "")
    setName(program?.name ?? "")
    setErrors({})
    setError(null)
  }, [open, program, departments])

  const submit = () => {
    const found = {
      ...(departmentId ? {} : { department: "Departemen wajib dipilih." }),
      ...(level ? {} : { level: "Jenjang wajib dipilih." }),
      ...(name.trim() ? {} : { name: "Nama wajib diisi." }),
    }
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const input = { department_id: departmentId, level: level as StudyProgramLevel, name: name.trim() }
    save(
      setSaving,
      setError,
      () => (program ? adminApi.updateStudyProgram(program.id, input) : adminApi.createStudyProgram(input)),
      (saved) => onSaved(saved, !program),
    )
  }

  return (
    <FormShell
      open={open}
      title={program ? "Edit program studi" : "Tambah program studi"}
      saving={saving}
      error={error}
      submitLabel={program ? "Simpan perubahan" : "Tambah program studi"}
      onClose={onClose}
      onSubmit={submit}
    >
      <SelectField
        id="program-department"
        label="Departemen"
        required
        placeholder="Pilih departemen"
        options={departments.map((item) => ({ value: item.id, label: `${item.code} · ${item.name}` }))}
        value={departmentId}
        onChange={(event) => setDepartmentId(event.target.value)}
        error={errors.department}
        disabled={saving}
      />
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <SelectField
          id="program-level"
          label="Jenjang"
          required
          placeholder="Pilih"
          options={toOptions(LEVEL_LABELS)}
          value={level}
          onChange={(event) => setLevel(event.target.value)}
          error={errors.level}
          disabled={saving}
        />
        <FormField
          id="program-name"
          label="Nama program studi"
          required
          maxLength={255}
          placeholder="Contoh: Teknik Informatika"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
          disabled={saving}
        />
      </div>
      {level && name.trim() && (
        <p className="-mt-2 type-caption text-fg-muted">
          Ditampilkan sebagai{" "}
          <span className="font-medium text-fg">
            {LEVEL_LABELS[level as StudyProgramLevel]} {name.trim()}
          </span>
          . Nama ini juga dipakai di kolom prodi pada file import.
        </p>
      )}
    </FormShell>
  )
}
