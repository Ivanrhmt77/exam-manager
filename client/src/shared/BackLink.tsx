import type { ReactNode } from "react"
import { Link } from "react-router"
import { ArrowLeft } from "lucide-react"

export default function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 type-label-lg text-neutral-500 hover:text-neutral-900">
      <ArrowLeft className="size-4" aria-hidden="true" />
      {children}
    </Link>
  )
}
