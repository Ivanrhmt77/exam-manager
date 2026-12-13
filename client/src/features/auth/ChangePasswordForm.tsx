import { useState, type ChangeEvent, type FormEvent } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAuth, type User } from "@/lib/auth"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import { MIN_PASSWORD_LENGTH, validateChangePassword, type FieldErrors } from "@/features/auth/validation"

type Fields = "currentPassword" | "newPassword" | "confirmPassword"

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" }

export default function ChangePasswordForm({ onSuccess }: { onSuccess?: (user: User) => void }) {
  const { changePassword } = useAuth()
  const [values, setValues] = useState(EMPTY)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Fields>>({})
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const update = (field: Fields) => (event: ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors = validateChangePassword(values)
    setFieldErrors(errors)
    setError(null)
    setSuccess(false)
    if (Object.keys(errors).length > 0) return
    setSubmitting(true)
    try {
      const user = await changePassword(values.currentPassword, values.newPassword)
      setValues(EMPTY)
      setSuccess(true)
      onSuccess?.(user)
    } catch (err) {
      setError(getApiErrorMessage(err, "Gagal mengganti password. Coba lagi."))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
      {error && <Alert variant="error">{error}</Alert>}
      {success && <Alert variant="success">Password berhasil diganti.</Alert>}
      <FormField
        id="current-password"
        type="password"
        label="Password saat ini"
        autoComplete="current-password"
        required
        value={values.currentPassword}
        onChange={update("currentPassword")}
        disabled={submitting}
        error={fieldErrors.currentPassword}
      />
      <FormField
        id="new-password"
        type="password"
        label="Password baru"
        autoComplete="new-password"
        required
        hint={`Minimal ${MIN_PASSWORD_LENGTH} karakter.`}
        value={values.newPassword}
        onChange={update("newPassword")}
        disabled={submitting}
        error={fieldErrors.newPassword}
      />
      <FormField
        id="confirm-password"
        type="password"
        label="Konfirmasi password baru"
        autoComplete="new-password"
        required
        value={values.confirmPassword}
        onChange={update("confirmPassword")}
        disabled={submitting}
        error={fieldErrors.confirmPassword}
      />
      <Button type="submit" size="lg" disabled={submitting} className="h-11 w-full sm:w-auto sm:self-end sm:px-5">
        {submitting ? (
          <>
            <Loader2 className="animate-spin" aria-hidden="true" />
            Menyimpan…
          </>
        ) : (
          "Simpan password"
        )}
      </Button>
    </form>
  )
}
