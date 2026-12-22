import { Link, useNavigate } from "react-router"
import { ArrowLeft, LogOut } from "lucide-react"
import { homePath, useAuth, useCurrentUser } from "@/lib/auth"
import AppLogo from "@/shared/AppLogo"
import Alert from "@/shared/Alert"
import ChangePasswordForm from "@/features/auth/ChangePasswordForm"

export default function ChangePasswordPage() {
  const { logout } = useAuth()
  const user = useCurrentUser()
  const navigate = useNavigate()
  const forced = user.must_change_password

  return (
    <div className="flex min-h-screen animate-page-in flex-col items-center justify-center gap-8 bg-canvas px-4 py-10 text-fg">
      <AppLogo />
      <div className="flex w-full max-w-110 flex-col gap-6 rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="type-page-title">Ganti kata sandi</h1>
          <p className="type-body text-fg-muted">
            Akun <span className="font-medium text-fg">{user.email}</span>
          </p>
        </div>
        {forced && <Alert variant="info">Demi keamanan, ganti kata sandi awal Anda sebelum melanjutkan.</Alert>}
        <ChangePasswordForm onSuccess={(updated) => navigate(homePath(updated.role), { replace: true })} />
      </div>
      {forced ? (
        <button
          type="button"
          onClick={logout}
          className="flex items-center gap-2 type-label text-fg-muted transition-colors hover:text-fg"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Keluar
        </button>
      ) : (
        <Link
          to={homePath(user.role)}
          className="flex items-center gap-2 type-label text-fg-muted transition-colors hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali
        </Link>
      )}
    </div>
  )
}
