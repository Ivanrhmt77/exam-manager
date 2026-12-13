import { Link } from "react-router"
import { UserRound } from "lucide-react"
import { useCurrentUser } from "@/lib/auth"
import PageHeader from "@/shared/PageHeader"

export default function StudentDashboardPage() {
  const user = useCurrentUser()

  return (
    <div className="space-y-5 p-6">
      <PageHeader title={`Selamat datang, ${user.name}`} description="Ringkasan akun mahasiswa Anda." />
      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <p className="type-body-md text-neutral-600">
          Fitur ujian online belum tersedia pada versi ini. Anda dapat melihat data akun dan mengganti password
          melalui halaman profil.
        </p>
        <Link
          to="/student/profile"
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-200 px-4 type-label-lg text-neutral-700 hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
        >
          <UserRound className="size-4" aria-hidden="true" />
          Buka profil
        </Link>
      </div>
    </div>
  )
}
