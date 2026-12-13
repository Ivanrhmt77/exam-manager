import { Construction } from "lucide-react"
import PageHeader from "@/shared/PageHeader"

type PlaceholderPageProps = {
  title: string
  description?: string
  milestone: string
}

export default function PlaceholderPage({ title, description, milestone }: PlaceholderPageProps) {
  return (
    <div className="space-y-5 p-6">
      <PageHeader title={title} description={description} />
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-white px-6 py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-neutral-100">
          <Construction className="size-6 text-neutral-500" aria-hidden="true" />
        </span>
        <p className="mt-4 type-title-md text-neutral-900">Halaman sedang dikembangkan</p>
        <p className="mt-1 max-w-md type-body-md text-neutral-500">
          Fitur ini akan tersedia pada milestone {milestone}.
        </p>
      </div>
    </div>
  )
}
