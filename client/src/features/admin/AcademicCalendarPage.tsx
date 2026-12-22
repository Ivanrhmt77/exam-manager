import { useEffect, useState } from "react"
import { Check, Loader2, Pencil, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import { cn } from "@/lib/utils"
import Badge from "@/shared/Badge"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import SelectField from "@/shared/SelectField"
import { useToast } from "@/shared/Toast"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import {
  PERIOD_CHANGED_EVENT,
  TERM_LABELS,
  formatAcademicYear,
  formatDate,
  type AcademicYearCalendar,
  type ClassStatus,
  type Term,
} from "@/shared/academic"
import { adminApi } from "@/features/admin/api"

type Starts = Record<Term, string>

function toIso(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function dayBefore(iso: string) {
  const [year, month, day] = iso.split("-").map(Number)
  return toIso(new Date(year, month - 1, day - 1))
}

function startsOf(calendar: AcademicYearCalendar): Starts {
  return Object.fromEntries(calendar.periods.map((period) => [period.term, period.start_date])) as Starts
}

function rowErrors(calendar: AcademicYearCalendar, starts: Starts) {
  const terms = calendar.periods.map((period) => period.term)
  return terms.map((term, index) => {
    const value = starts[term]
    if (!value) return "Tanggal mulai wajib diisi."
    if (index === 0 && value < calendar.earliest_start)
      return `Paling awal ${formatDate(calendar.earliest_start)} (setelah Antara Genap tahun sebelumnya mulai).`
    if (index > 0 && starts[terms[index - 1]] && value <= starts[terms[index - 1]])
      return `Harus setelah tanggal mulai ${TERM_LABELS[terms[index - 1]]}.`
    if (index === terms.length - 1 && value >= calendar.next_year_start)
      return `Harus sebelum ${formatDate(calendar.next_year_start)} (Ganjil tahun berikutnya mulai).`
    return null
  })
}

function currentTerm(calendar: AcademicYearCalendar, starts: Starts, today: string) {
  if (today >= calendar.next_year_start) return null
  const started = calendar.periods.filter((period) => starts[period.term] && starts[period.term] <= today)
  return started.length > 0 ? started[started.length - 1].term : null
}

function statusOf(calendar: AcademicYearCalendar, index: number): ClassStatus {
  const currentIndex = calendar.periods.findIndex((period) => period.current)
  if (currentIndex === -1) return calendar.academic_year < calendar.current_academic_year ? "completed" : "upcoming"
  if (index === currentIndex) return "active"
  return index < currentIndex ? "completed" : "upcoming"
}

function PeriodStatusBadge({ status }: { status: ClassStatus }) {
  if (status === "active") return <Badge tone="success">Sedang berjalan</Badge>
  if (status === "completed") return <Badge>Selesai</Badge>
  return null
}

export default function AcademicCalendarPage() {
  const toast = useToast()
  const [year, setYear] = useState<number | null>(null)
  const [thisYear, setThisYear] = useState<number | null>(null)
  const { data, error, loading, reload } = useAsync(() => adminApi.academicCalendar(year), [year])
  const [calendar, setCalendar] = useState<AcademicYearCalendar | null>(null)
  const [editingTerm, setEditingTerm] = useState<Term | null>(null)
  const [draft, setDraft] = useState("")
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const today = toIso(new Date())

  useEffect(() => {
    if (!data) return
    setCalendar(data)
    setEditingTerm(null)
    setThisYear((value) => value ?? data.current_academic_year)
  }, [data])

  const shown = calendar && calendar.academic_year === (year ?? calendar.current_academic_year) ? calendar : null
  const saved = shown ? startsOf(shown) : null
  const starts = saved && editingTerm ? { ...saved, [editingTerm]: draft } : saved
  const editingIndex = shown && editingTerm ? shown.periods.findIndex((period) => period.term === editingTerm) : -1
  const editError = shown && starts && editingIndex >= 0 ? rowErrors(shown, starts)[editingIndex] : null
  const nowTerm = shown?.periods.find((period) => period.current)?.term ?? null
  const newTerm = shown && starts && editingTerm && !editError ? currentTerm(shown, starts, today) : nowTerm
  const yearOptions =
    thisYear === null
      ? []
      : [thisYear - 1, thisYear, thisYear + 1].map((value) => ({
          value: String(value),
          label: formatAcademicYear(value),
        }))

  const startEdit = (term: Term, value: string) => {
    setEditingTerm(term)
    setDraft(value)
    setSaveError(null)
  }

  const cancelEdit = () => {
    setEditingTerm(null)
    setSaveError(null)
  }

  const save = async () => {
    if (!shown || !starts || !editingTerm || editError) return
    setSaving(true)
    setSaveError(null)
    try {
      const result = await adminApi.saveAcademicCalendar(shown.academic_year, starts)
      setCalendar(result)
      setEditingTerm(null)
      toast(
        `${TERM_LABELS[editingTerm]} ${formatAcademicYear(result.academic_year)} mulai ${formatDate(starts[editingTerm])}.`,
      )
      window.dispatchEvent(new Event(PERIOD_CHANGED_EVENT))
    } catch (err) {
      setSaveError(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Page>
      <PageHeader title="Kalender Akademik" description="Semester berganti otomatis pada tanggal mulainya." />
      <Panel>
        <PanelToolbar>
          <div className="w-48">
            <SelectField
              id="calendar-year"
              aria-label="Tahun ajaran"
              options={yearOptions}
              value={String(year ?? thisYear ?? "")}
              onChange={(event) => setYear(Number(event.target.value))}
              disabled={editingTerm !== null || yearOptions.length === 0}
            />
          </div>
        </PanelToolbar>
        {loading && !shown ? (
          <LoadingRows rows={4} />
        ) : error && !shown ? (
          <ErrorState error={error} onRetry={reload} />
        ) : (
          shown &&
          starts && (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Semester</Th>
                    <Th>Mulai</Th>
                    <Th>Selesai</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {shown.periods.map((period, index) => {
                    const next = shown.periods[index + 1]
                    const end = next ? starts[next.term] : shown.next_year_start
                    const editing = editingTerm === period.term
                    const status = statusOf(shown, index)
                    const done = status === "completed"
                    return (
                      <Tr key={period.term} className={cn(period.current && "bg-primary-50/40 hover:bg-primary-50/60")}>
                        <Td>
                          <span className="flex h-9 items-center gap-2">
                            <span
                              className={cn(
                                "size-2 rounded-full",
                                period.current ? "bg-success-500" : done ? "bg-neutral-200" : "bg-neutral-400",
                              )}
                              aria-hidden="true"
                            />
                            <span className={cn("font-medium", done ? "text-fg-subtle" : "text-fg")}>
                              {TERM_LABELS[period.term]}
                            </span>
                          </span>
                        </Td>
                        <Td>
                          <div className="flex h-9 items-center gap-1">
                            {editing ? (
                              <Input
                                type="date"
                                autoFocus
                                aria-label={`Tanggal mulai ${TERM_LABELS[period.term]}`}
                                aria-invalid={Boolean(editError)}
                                className="h-9 w-44 text-sm"
                                value={draft}
                                onChange={(event) => setDraft(event.target.value)}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") void save()
                                  if (event.key === "Escape") cancelEdit()
                                }}
                                disabled={saving}
                              />
                            ) : (
                              <span className={cn("w-44 px-2.5", done ? "text-fg-subtle" : "text-fg")}>
                                {formatDate(period.start_date)}
                              </span>
                            )}
                            <span className="flex w-[4.25rem] items-center gap-1">
                              {editing ? (
                                <>
                                  <Button
                                    size="icon-sm"
                                    onClick={save}
                                    disabled={saving || Boolean(editError) || draft === saved?.[period.term]}
                                    aria-label="Simpan tanggal"
                                  >
                                    {saving ? (
                                      <Loader2 className="animate-spin" aria-hidden="true" />
                                    ) : (
                                      <Check aria-hidden="true" />
                                    )}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    onClick={cancelEdit}
                                    disabled={saving}
                                    aria-label="Batal"
                                  >
                                    <X aria-hidden="true" />
                                  </Button>
                                </>
                              ) : (
                                !done && (
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    onClick={() => startEdit(period.term, period.start_date)}
                                    disabled={editingTerm !== null}
                                    aria-label={`Ubah tanggal mulai ${TERM_LABELS[period.term]}`}
                                    title="Ubah tanggal mulai"
                                  >
                                    <Pencil aria-hidden="true" />
                                  </Button>
                                )
                              )}
                            </span>
                          </div>
                        </Td>
                        <Td>
                          <span className={cn("flex h-9 items-center", done ? "text-fg-subtle" : "text-fg-secondary")}>
                            {end ? formatDate(dayBefore(end)) : "–"}
                          </span>
                        </Td>
                        <Td>
                          <span className="flex h-9 items-center">
                            <PeriodStatusBadge status={status} />
                          </span>
                        </Td>
                      </Tr>
                    )
                  })}
                </tbody>
              </Table>
              {editingTerm && editingIndex >= 0 ? (
                <div className="flex min-h-11 flex-col justify-center gap-1 px-4 py-3 type-caption">
                  {draft !== shown.periods[editingIndex].default_start_date && (
                    <button
                      type="button"
                      className="self-start text-primary-700 hover:underline disabled:opacity-50"
                      onClick={() => setDraft(shown.periods[editingIndex].default_start_date)}
                      disabled={saving}
                    >
                      Kembalikan {TERM_LABELS[editingTerm]} ke{" "}
                      {formatDate(shown.periods[editingIndex].default_start_date)}
                    </button>
                  )}
                  {editError && <p className="text-danger-600">{editError}</p>}
                  {!editError && newTerm !== nowTerm && (
                    <p className="text-warning-700">
                      {newTerm
                        ? `Setelah disimpan, semester sekarang menjadi ${TERM_LABELS[newTerm]} dan status kelas ikut berubah.`
                        : "Setelah disimpan, semester sekarang berpindah tahun ajaran dan status kelas ikut berubah."}
                    </p>
                  )}
                  {saveError && <p className="text-danger-600">{saveError}</p>}
                </div>
              ) : (
                <p className="flex min-h-11 items-center px-4 py-3 type-caption text-fg-muted">
                  Tanggal selesai adalah sehari sebelum semester berikutnya dimulai.
                </p>
              )}
            </>
          )
        )}
      </Panel>
    </Page>
  )
}
