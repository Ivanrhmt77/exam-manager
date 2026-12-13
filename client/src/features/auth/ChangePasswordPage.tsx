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
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-neutral-50 px-4 py-10 text-neutral-900">
      <AppLogo />
      <div className="flex w-full max-w-110 flex-col gap-6 rounded-xl border border-neutral-200 bg-white p-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="type-headline-md">Ganti password</h1>
          <p className="type-body-md text-neutral-500">
            Masuk sebagai <span className="font-medium text-neutral-700">{user.email}</span>
          </p>
        </div>
        {forced && (
          <Alert variant="info">
            Demi keamanan, ganti password awal Anda sebelum menggunakan ExamManager.
          </Alert>
        )}
        <ChangePasswordForm onSuccess={(updated) => navigate(homePath(updated.role), { replace: true })} />
      </div>
      {forced ? (
        <button
          type="button"
          onClick={logout}
          className="flex items-center gap-2 type-label-lg text-neutral-500 hover:text-neutral-900"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Keluar
        </button>
      ) : (
        <Link
          to={homePath(user.role)}
          className="flex items-center gap-2 type-label-lg text-neutral-500 hover:text-neutral-900"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali
        </Link>
      )}
    </div>
  )
}
