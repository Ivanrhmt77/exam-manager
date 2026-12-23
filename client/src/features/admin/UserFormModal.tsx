import { useEffect, useState, type ChangeEvent, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import type { User } from "@/lib/auth"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import SelectField from "@/shared/SelectField"
import { adminApi, type ManagedRole } from "@/features/admin/api"
import { UNIT_LABEL } from "@/features/admin/importers"
import { validateUserForm, type UserFormValues } from "@/features/admin/validation"
import { LIMITS } from "@/lib/limits"

type UserFormModalProps = {
  role: ManagedRole
  open: boolean
  user: User | null
  onClose: () => void
  onSaved: (user: User, created: boolean) => void
}

const EMPTY: UserFormValues = { name: "", email: "", identifier: "", unit: "" }

export default function UserFormModal({ role, open, user, onClose, onSaved }: UserFormModalProps) {
  const [values, setValues] = useState<UserFormValues>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof UserFormValues, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const idLabel = role === "lecturer" ? "NIP" : "NRP"
  const roleLabel = role === "lecturer" ? "dosen" : "mahasiswa"
  const unitLabel = UNIT_LABEL[role]
  const units = useAsync(
    () =>
      !open
        ? Promise.resolve([])
        : role === "lecturer"
          ? adminApi
              .departments()
              .then((items) => items.map((item) => ({ value: item.id, label: `${item.code} · ${item.name}` })))
          : adminApi.studyPrograms().then((items) => items.map((item) => ({ value: item.id, label: item.label }))),
    [open, role],
  )

  useEffect(() => {
    if (!open) return
    setValues(
      user
        ? {
            name: user.name,
            email: user.email,
            identifier: (role === "lecturer" ? user.nip : user.nrp) ?? "",
            unit: (role === "lecturer" ? user.department?.id : user.study_program?.id) ?? "",
          }
        : EMPTY,
    )
    setErrors({})
    setError(null)
  }, [open, user, role])

  const set = (field: keyof UserFormValues) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const found = validateUserForm(values, idLabel, unitLabel)
    setErrors(found)
    setError(null)
    if (Object.keys(found).length > 0) return
    const identifierKey = role === "lecturer" ? "nip" : "nrp"
    const unitKey = role === "lecturer" ? "department_id" : "study_program_id"
    setSaving(true)
    try {
      const saved = user
        ? await adminApi.updateUser(user.id, {
            name: values.name.trim(),
            [identifierKey]: values.identifier.trim(),
            [unitKey]: values.unit,
          })
        : await adminApi.createUser(role, {
            name: values.name.trim(),
            email: values.email.trim().toLowerCase(),
            [identifierKey]: values.identifier.trim(),
            [unitKey]: values.unit,
          })
      onSaved(saved, !user)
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
      title={user ? `Edit ${roleLabel}` : `Tambah ${roleLabel}`}
      description={
        user ? undefined : `Password awal sama dengan ${idLabel}. Pengguna wajib menggantinya saat pertama kali login.`
      }
    >
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert variant="error">{error}</Alert>}
          <FormField
            id="user-name"
            maxLength={LIMITS.personName}
            label="Nama lengkap"
            required
            value={values.name}
            onChange={set("name")}
            error={errors.name}
            disabled={saving}
          />
          <FormField
            id="user-email"
            maxLength={LIMITS.email}
            type="email"
            label="Email"
            required={!user}
            value={values.email}
            onChange={set("email")}
            error={errors.email}
            disabled={saving || Boolean(user)}
            hint={user ? "Email tidak dapat diubah." : undefined}
          />
          <FormField
            id="user-identifier"
            maxLength={LIMITS.identifier}
            label={idLabel}
            required
            inputMode="numeric"
            value={values.identifier}
            onChange={set("identifier")}
            error={errors.identifier}
            disabled={saving}
            hint={user ? `Mengubah ${idLabel} tidak mengubah password.` : undefined}
          />
          <SelectField
            id="user-unit"
            label={unitLabel}
            required
            placeholder={units.loading ? "Memuat…" : `Pilih ${unitLabel.toLowerCase()}`}
            options={units.data ?? []}
            value={values.unit}
            onChange={set("unit")}
            error={errors.unit ?? (units.error ? getApiErrorMessage(units.error) : undefined)}
            disabled={saving}
          />
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {user ? "Simpan perubahan" : `Tambah ${roleLabel}`}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
