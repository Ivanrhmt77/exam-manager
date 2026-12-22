import { ROLE_LABELS, useCurrentUser } from "@/lib/auth"
import { DetailList, Page, Section } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import ChangePasswordForm from "@/features/auth/ChangePasswordForm"

export default function ProfilePage() {
  const user = useCurrentUser()
  const details = [
    { label: "Nama", value: user.name },
    { label: "Email", value: user.email },
    { label: "Peran", value: ROLE_LABELS[user.role] },
    ...(user.nip ? [{ label: "NIP", value: user.nip }] : []),
    ...(user.nrp ? [{ label: "NRP", value: user.nrp }] : []),
  ]

  return (
    <Page>
      <PageHeader title="Profil" />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Section title="Data akun" description="Hubungi admin bila ada data yang perlu diubah.">
          <DetailList items={details} columns={2} />
        </Section>
        <Section title="Ganti kata sandi">
          <ChangePasswordForm />
        </Section>
      </div>
    </Page>
  )
}
