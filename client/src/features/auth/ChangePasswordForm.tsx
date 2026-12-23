import { useState, type ChangeEvent, type FormEvent, type ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAuth, type User } from "@/lib/auth"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import { FormSection } from "@/shared/Layout"
import { MIN_PASSWORD_LENGTH, validateChangePassword, type FieldErrors } from "@/features/auth/validation"
import { LIMITS } from "@/lib/limits"

type Fields = "currentPassword" | "newPassword" | "confirmPassword"

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" }

export default function ChangePasswordForm({
  onSuccess,
  secondaryAction,
}: {
  onSuccess: (user: User) => void
  secondaryAction: ReactNode
}) {
  const { changePassword } = useAuth()
  const [values, setValues] = useState(EMPTY)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Fields>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (field: Fields) => (event: ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors = validateChangePassword(values)
    setFieldErrors(errors)
    setError(null)
    if (Object.keys(errors).length > 0) return
    setSubmitting(true)
    try {
      const user = await changePassword(values.currentPassword, values.newPassword)
      setValues(EMPTY)
      onSuccess(user)
    } catch (err) {
      setError(getApiErrorMessage(err, "Gagal mengganti password. Coba lagi."))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
      {error && <Alert variant="error">{error}</Alert>}
      <FormSection title="Password saat ini" description="Untuk memastikan perubahan ini dilakukan oleh Anda.">
        <FormField
          id="current-password"
          maxLength={LIMITS.password}
          type="password"
          label="Password saat ini"
          autoComplete="current-password"
          required
          value={values.currentPassword}
          onChange={update("currentPassword")}
          disabled={submitting}
          error={fieldErrors.currentPassword}
        />
      </FormSection>
      <FormSection title="Password baru">
        <FormField
          id="new-password"
          maxLength={LIMITS.password}
          type="password"
          label="Password baru"
          autoComplete="new-password"
          required
          hint={`Minimal ${MIN_PASSWORD_LENGTH} karakter dan berbeda dari password saat ini.`}
          value={values.newPassword}
          onChange={update("newPassword")}
          disabled={submitting}
          error={fieldErrors.newPassword}
        />
        <FormField
          id="confirm-password"
          maxLength={LIMITS.password}
          type="password"
          label="Ulangi password baru"
          autoComplete="new-password"
          required
          value={values.confirmPassword}
          onChange={update("confirmPassword")}
          disabled={submitting}
          error={fieldErrors.confirmPassword}
        />
      </FormSection>
      <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        {secondaryAction}
        <Button type="submit" size="lg" disabled={submitting} className="h-11 sm:px-5">
          {submitting ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              Menyimpan…
            </>
          ) : (
            "Simpan password baru"
          )}
        </Button>
      </div>
    </form>
  )
}
