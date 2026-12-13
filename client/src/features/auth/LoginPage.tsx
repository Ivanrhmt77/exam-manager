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

function RoleCard({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex gap-3 rounded-xl border border-neutral-200 bg-white p-4">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200">
        <Icon className="size-4.5 text-primary-500" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="type-title-sm text-neutral-900">{title}</span>
        <span className="type-body-sm text-neutral-500">{description}</span>
      </div>
    </div>
  )
}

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
      <div className="hidden w-[44%] max-w-140 flex-col justify-between border-r border-primary-200 bg-primary-50 p-12 text-neutral-900 lg:flex">
        <AppLogo />
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h2 className="type-headline-lg">Pembuatan soal ujian berbasis materi kuliah.</h2>
            <p className="type-body-md text-neutral-500">
              Unggah materi, kelola topik, dan susun bank soal dengan bantuan LLM. Setiap soal hasil AI
              ditinjau dosen sebelum masuk bank soal.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <RoleCard icon={ShieldCheck} title="Admin" description="Kelola dosen, mahasiswa, mata kuliah, dan kelas." />
            <RoleCard
              icon={BookOpen}
              title="Dosen"
              description="Kelola materi, topik, dan bank soal dengan bantuan LLM."
            />
            <RoleCard icon={ClipboardCheck} title="Mahasiswa" description="Lihat profil dan kelas yang diikuti." />
          </div>
        </div>
        <p className="type-body-sm text-neutral-500">© 2026 ExamManager</p>
      </div>

      <div className="flex w-full flex-col items-center justify-center gap-8 bg-neutral-50 px-4 py-10 text-neutral-900">
        <div className="lg:hidden">
          <AppLogo />
        </div>
        <div className="flex w-full max-w-100 flex-col gap-6 rounded-xl border border-neutral-200 bg-white p-8">
          <div className="flex flex-col gap-1.5">
            <h1 className="type-headline-md">Masuk ke ExamManager</h1>
            <p className="type-body-md text-neutral-500">
              Gunakan email dan password akun terdaftar Anda. Akun dibuat oleh Admin kampus.
            </p>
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
                "Masuk"
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}
