import { useState, type FormEvent } from "react"
import { Navigate, useLocation, useNavigate } from "react-router"
import { BookOpen, ClipboardCheck, Loader2, ShieldCheck, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { resolvePostLoginPath, useAuth } from "@/lib/auth"
import AppLogo from "@/shared/AppLogo"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import { validateLogin, type FieldErrors } from "@/features/auth/validation"

type LoginLocationState = { from?: string; expired?: boolean } | null

const HIGHLIGHTS: { icon: LucideIcon; text: string }[] = [
  { icon: BookOpen, text: "Soal disusun dari materi kuliah Anda sendiri." },
  { icon: ShieldCheck, text: "Setiap soal buatan AI ditinjau dosen sebelum dipakai." },
  { icon: ClipboardCheck, text: "Ujian online dengan penilaian otomatis." },
]

export default function LoginPage() {
  const { status, user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as LoginLocationState

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<"email" | "password">>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (status === "authenticated" && user && !submitting) {
    return <Navigate to={resolvePostLoginPath(user)} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors = validateLogin({ email, password })
    setFieldErrors(errors)
    setError(null)
    if (Object.keys(errors).length > 0) return
    setSubmitting(true)
    try {
      const loggedIn = await login(email.trim().toLowerCase(), password)
      navigate(resolvePostLoginPath(loggedIn, state?.from), { replace: true })
    } catch (err) {
      setError(getApiErrorMessage(err, "Gagal masuk. Coba lagi."))
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen w-full">
      <div className="hidden w-[44%] max-w-140 flex-col justify-between border-r border-primary-200 bg-primary-50 p-12 text-fg lg:flex">
        <AppLogo />
        <div className="space-y-8">
          <h2 className="max-w-md type-display text-balance text-fg">Soal ujian dari materi kuliah Anda.</h2>
          <ul className="space-y-4">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 type-body-lg text-fg-secondary">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface">
                  <Icon className="size-4.5 text-primary-600" aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="type-caption text-fg-muted">© 2026 ExamManager</p>
      </div>

      <div className="flex w-full animate-page-in flex-col items-center justify-center gap-8 bg-canvas px-4 py-10 text-fg">
        <div className="lg:hidden">
          <AppLogo />
        </div>
        <div className="flex w-full max-w-100 flex-col gap-6 rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-1.5">
            <h1 className="type-page-title">Masuk</h1>
            <p className="type-body text-fg-muted">Gunakan akun yang diberikan admin kampus.</p>
          </div>
          <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
            {error ? (
              <Alert variant="error">{error}</Alert>
            ) : (
              state?.expired && <Alert variant="info">Sesi Anda berakhir. Silakan masuk kembali.</Alert>
            )}
            <FormField
              id="email"
              name="email"
              type="email"
              label="Email"
              placeholder="nama@kampus.ac.id"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={submitting}
              error={fieldErrors.email}
            />
            <FormField
              id="password"
              name="password"
              type="password"
              label="Kata sandi"
              placeholder="Masukkan kata sandi"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={submitting}
              error={fieldErrors.password}
            />
            <Button type="submit" size="lg" disabled={submitting} className="h-11 w-full">
              {submitting ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  Memproses…
                </>
              ) : (
                "Masuk"
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}
