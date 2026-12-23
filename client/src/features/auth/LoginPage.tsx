import { useState, type FormEvent } from "react"
import { Navigate, useLocation, useNavigate } from "react-router"
import { BookOpen, ClipboardCheck, Loader2, ShieldCheck, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { resolvePostLoginPath, useAuth } from "@/lib/auth"
import background from "@/assets/login-background.webp"
import AppLogo from "@/shared/AppLogo"
import Alert from "@/shared/Alert"
import FormField from "@/shared/FormField"
import { validateLogin, type FieldErrors } from "@/features/auth/validation"
import { LIMITS } from "@/lib/limits"

type LoginLocationState = { from?: string; expired?: boolean } | null

const HIGHLIGHTS: { icon: LucideIcon; text: string }[] = [
  { icon: BookOpen, text: "Soal ujian disusun dari materi kuliah." },
  { icon: ShieldCheck, text: "Setiap soal buatan AI diperiksa dosen sebelum dipakai." },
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
      setError(getApiErrorMessage(err, "Gagal login. Coba lagi."))
      setSubmitting(false)
    }
  }

  return (
    <div className="relative isolate flex min-h-screen w-full overflow-hidden bg-primary-900">
      <img
        src={background}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 -z-20 size-full scale-110 object-cover blur-[3px]"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-br from-primary-900/90 via-primary-900/80 to-neutral-900/85" />
      <div className="absolute inset-0 -z-10 hidden bg-linear-to-r from-neutral-900/70 via-neutral-900/30 to-transparent lg:block" />

      <div className="flex min-h-screen w-full animate-page-in flex-col items-center px-4 sm:px-8">
        <div className="grid w-full max-w-5xl flex-1 content-center items-center gap-12 py-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-20">
          <div className="hidden space-y-8 text-white lg:block">
            <h2 className="type-display text-balance text-white text-shadow-lg">Soal ujian dari materi kuliah.</h2>
            <ul className="space-y-4">
              {HIGHLIGHTS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 type-body-lg font-medium text-white text-shadow-md">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/30 backdrop-blur-sm">
                    <Icon className="size-4.5 text-white" aria-hidden="true" />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <div className="mx-auto flex w-full max-w-100 flex-col gap-6 rounded-2xl bg-surface p-6 shadow-2xl shadow-neutral-900/40 sm:p-8">
            <AppLogo />
            <div className="flex flex-col gap-1.5">
              <h1 className="type-page-title">Login</h1>
              <p className="type-body text-fg-muted">Gunakan akun yang diberikan oleh admin.</p>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
              {error ? (
                <Alert variant="error">{error}</Alert>
              ) : (
                state?.expired && <Alert variant="info">Sesi Anda berakhir. Silakan login kembali.</Alert>
              )}
              <FormField
                id="email"
                maxLength={LIMITS.email}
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
                maxLength={LIMITS.password}
                name="password"
                type="password"
                label="Password"
                placeholder="Masukkan password"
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
                  "Login"
                )}
              </Button>
            </form>
          </div>
        </div>
        <p className="pb-6 type-caption text-white/75">© 2026 ExamManager</p>
      </div>
    </div>
  )
}
