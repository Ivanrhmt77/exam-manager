import { ROLE_LABELS, useCurrentUser } from "@/lib/auth"
import PageHeader from "@/shared/PageHeader"
import ChangePasswordForm from "@/features/auth/ChangePasswordForm"

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
      <dt className="type-label-md text-neutral-500">{label}</dt>
      <dd className="type-body-md break-words text-neutral-900 sm:col-span-2">{value}</dd>
    </div>
  )
}

export default function ProfilePage() {
  const user = useCurrentUser()

  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Profil" description="Data akun Anda dan pengaturan password." />
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-neutral-200 bg-white" aria-labelledby="profile-account">
          <div className="border-b border-neutral-200 px-5 py-4">
            <h2 id="profile-account" className="type-title-md text-neutral-900">
              Data akun
            </h2>
            <p className="mt-0.5 type-body-sm text-neutral-500">Perubahan data akun dilakukan oleh Admin.</p>
          </div>
          <dl className="divide-y divide-neutral-100 px-5">
            <ProfileRow label="Nama" value={user.name} />
            <ProfileRow label="Email" value={user.email} />
            <ProfileRow label="Peran" value={ROLE_LABELS[user.role]} />
            {user.nip && <ProfileRow label="NIP" value={user.nip} />}
            {user.nrp && <ProfileRow label="NRP" value={user.nrp} />}
          </dl>
        </section>
        <section className="rounded-xl border border-neutral-200 bg-white" aria-labelledby="profile-password">
          <div className="border-b border-neutral-200 px-5 py-4">
            <h2 id="profile-password" className="type-title-md text-neutral-900">
              Ganti password
            </h2>
          </div>
          <div className="p-5">
            <ChangePasswordForm />
          </div>
        </section>
      </div>
    </div>
  )
}
