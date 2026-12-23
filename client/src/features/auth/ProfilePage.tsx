import { useLocation, useNavigate } from "react-router"
import { KeyRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ROLE_LABELS, useCurrentUser } from "@/lib/auth"
import Alert from "@/shared/Alert"
import { DetailList, Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"

export default function ProfilePage() {
  const user = useCurrentUser()
  const navigate = useNavigate()
  const location = useLocation()
  const passwordChanged = (location.state as { passwordChanged?: boolean } | null)?.passwordChanged
  const details = [
    { label: "Nama", value: user.name },
    { label: "Email", value: user.email },
    { label: "Peran", value: ROLE_LABELS[user.role] },
    ...(user.nip ? [{ label: "NIP", value: user.nip }] : []),
    ...(user.nrp ? [{ label: "NRP", value: user.nrp }] : []),
  ]

  return (
    <Page width="narrow">
      <PageHeader title="Profil" />
      {passwordChanged && <Alert variant="success">Password berhasil diganti.</Alert>}
      <Section title="Data akun" description="Hubungi admin bila ada data yang perlu diubah.">
        <DetailList items={details} columns={2} />
      </Section>
      <Section
        title="Password"
        description="Ganti password secara berkala untuk menjaga keamanan akun."
        actions={
          <Button variant="outline" onClick={() => navigate("/change-password")}>
            <KeyRound aria-hidden="true" />
            Ganti password
          </Button>
        }
      />
    </Page>
  )
}
