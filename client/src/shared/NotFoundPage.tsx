import { Link } from "react-router"
import { SearchX } from "lucide-react"
import { homePath, useAuth } from "@/lib/auth"

export default function NotFoundPage() {
  const { user } = useAuth()
  const target = user ? homePath(user.role) : "/login"

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-neutral-100">
        <SearchX className="size-7 text-neutral-500" aria-hidden="true" />
      </span>
      <h1 className="mt-4 type-headline-md text-neutral-900">Halaman tidak ditemukan</h1>
      <p className="mt-1 max-w-md type-body-md text-neutral-500">
        Alamat yang Anda buka tidak tersedia atau telah dipindahkan.
      </p>
      <Link
        to={target}
        className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary-600 px-4 type-label-lg text-white hover:bg-primary-700 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        Kembali ke beranda
      </Link>
    </div>
  )
}
