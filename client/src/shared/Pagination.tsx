import { useState } from "react"
import { paginate } from "@/lib/pagination"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"

type PaginationProps = {
  page: number
  pages: number
  start: number
  shown: number
  total: number
  onChange: (page: number) => void
}

export default function Pagination({ page, pages, start, shown, total, onChange }: PaginationProps) {
  if (total === 0) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <p className="type-caption text-fg-muted tabular-nums">
        Menampilkan {start + 1}–{start + shown} dari {total}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="type-label-sm text-fg-secondary tabular-nums">
          {page} / {pages}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => onChange(page + 1)}
          disabled={page >= pages}
          aria-label="Halaman berikutnya"
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

export function usePaged<T>(items: T[], size?: number) {
  const [page, setPage] = useState(1)
  const view = paginate(items, page, size)
  return {
    items: view.items,
    setPage,
    props: {
      page: view.page,
      pages: view.pages,
      start: view.start,
      shown: view.items.length,
      total: items.length,
      onChange: setPage,
    },
  }
}
