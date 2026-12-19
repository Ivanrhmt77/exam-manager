import { useEffect } from "react"
import { CalendarDays } from "lucide-react"
import { useAsync } from "@/lib/useAsync"
import { PERIOD_CHANGED_EVENT, fetchCurrentPeriod, formatDate, formatPeriod } from "@/shared/academic"

export default function PeriodChip() {
  const { data, reload } = useAsync(fetchCurrentPeriod, [])

  useEffect(() => {
    window.addEventListener(PERIOD_CHANGED_EVENT, reload)
    return () => window.removeEventListener(PERIOD_CHANGED_EVENT, reload)
  }, [reload])

  if (!data) return null
  const next = `Berikutnya ${formatPeriod(data.next_academic_year, data.next_term)}, mulai ${formatDate(data.next_start_date)}`

  return (
    <div
      className="hidden items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 md:flex"
      title={next}
    >
      <CalendarDays className="size-4 text-primary-600" aria-hidden="true" />
      <span className="flex flex-col leading-tight">
        <span className="type-label-sm text-neutral-500">Periode sekarang</span>
        <span className="type-label-md text-neutral-900">{formatPeriod(data.academic_year, data.term)}</span>
      </span>
      <span className="sr-only">{next}</span>
    </div>
  )
}
