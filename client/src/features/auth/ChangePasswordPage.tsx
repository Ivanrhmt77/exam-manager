import { useState } from "react"
import { useNavigate } from "react-router"
import { LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { homePath, useAuth, useCurrentUser } from "@/lib/auth"
import AppLogo from "@/shared/AppLogo"
import Alert from "@/shared/Alert"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { profilePath } from "@/shared/navigation"
import ChangePasswordForm from "@/features/auth/ChangePasswordForm"

export default function ChangePasswordPage() {
  const { logout } = useAuth()
  const user = useCurrentUser()
  const navigate = useNavigate()
  const [forced] = useState(user.must_change_password)
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="flex min-h-screen animate-page-in flex-col items-center justify-center gap-8 bg-canvas px-4 py-10 text-fg">
      <AppLogo />
      <div className="flex w-full max-w-110 flex-col gap-6 rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="type-page-title">Ganti password</h1>
          <p className="type-body text-fg-muted">
            Akun <span className="font-medium text-fg">{user.email}</span>
          </p>
        </div>
        {forced && <Alert variant="info">Demi keamanan, ganti password awal Anda sebelum melanjutkan.</Alert>}
        <ChangePasswordForm
          onSuccess={(updated) =>
            forced
              ? navigate(homePath(updated.role), { replace: true })
              : navigate(profilePath(updated.role), { replace: true, state: { passwordChanged: true } })
          }
          secondaryAction={
            forced ? (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                className="h-11 text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                onClick={() => setConfirming(true)}
              >
                <LogOut aria-hidden="true" />
                Logout
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-11"
                onClick={() => navigate(profilePath(user.role))}
              >
                Batal
              </Button>
            )
          }
        />
      </div>
      <ConfirmDialog
        open={confirming}
        title="Logout dari akun?"
        description="Password belum diganti. Anda perlu login lagi dengan password awal untuk melanjutkan."
        confirmLabel="Logout"
        onConfirm={async () => logout()}
        onClose={() => setConfirming(false)}
      />
    </div>
  )
}
