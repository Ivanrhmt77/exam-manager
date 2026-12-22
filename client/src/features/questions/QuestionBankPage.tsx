import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { FileQuestion, FilterX, ListChecks, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { pageCount } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import RowActions from "@/shared/RowActions"
import { SelectCheckbox } from "@/shared/selection"
import Pagination from "@/shared/Pagination"
import SearchInput from "@/shared/SearchInput"
import SelectField from "@/shared/SelectField"
import { Panel, PanelToolbar } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { questionsApi } from "@/features/questions/api"
import QuestionFormModal, { useQuestionSources } from "@/features/questions/QuestionFormModal"
import { QuestionBadges, SourceName } from "@/features/questions/QuestionMeta"
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  SOURCE_LABELS,
  filterParams,
  hasActiveFilters,
  materialLabel,
  readFilters,
  toOptions,
  topicLabel,
  type Question,
  type QuestionFilters,
} from "@/features/questions/questions"
import MathText from "@/shared/MathText"

const PAGE_SIZE = 20

export default function QuestionBankPage() {
  const course = useCourse()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const [search, setSearch] = useState(filters.q)
  const sources = useQuestionSources(course.id)
  const query = filterParams(filters, PAGE_SIZE)
  const { data, error, loading, reload } = useAsync(
    () => questionsApi.list(course.id, query),
    [course.id, JSON.stringify(query)],
  )
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Question | null>(null)
  const [deleting, setDeleting] = useState<string[] | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [selecting, setSelecting] = useState(false)
  const items = data?.items ?? []
  const pageSelected = items.length > 0 && items.every((question) => selected.has(question.id))
  const pagePartly = !pageSelected && items.some((question) => selected.has(question.id))
  const total = data?.total ?? 0
  const pages = pageCount(total, PAGE_SIZE)
  const filtered = hasActiveFilters(filters)

  const setFilters = (patch: Partial<QuestionFilters>) => {
    if (Object.keys(patch).some((key) => key !== "page")) setSelected(new Set())
    const next = { ...filters, page: 1, ...patch }
    const nextParams = new URLSearchParams()
    for (const [key, value] of Object.entries(next)) {
      if (key === "page" ? Number(value) > 1 : String(value).trim()) nextParams.set(key, String(value).trim())
    }
    setParams(nextParams, { replace: true })
  }

  useEffect(() => {
    if (search.trim() === filters.q.trim()) return
    const timer = setTimeout(() => setFilters({ q: search }), 300)
    return () => clearTimeout(timer)
  })

  useEffect(() => {
    if (data && filters.page > pages) setFilters({ page: pages })
  })

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (question: Question) => {
    setEditing(question)
    setFormOpen(true)
  }

  const saved = () => {
    toast(editing ? "Soal diperbarui." : "Soal ditambahkan ke bank soal.")
    setFormOpen(false)
    reload()
  }

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const togglePage = () =>
    setSelected((current) => {
      const next = new Set(current)
      for (const question of items) {
        if (pageSelected) next.delete(question.id)
        else next.add(question.id)
      }
      return next
    })

  const stopSelecting = () => {
    setSelected(new Set())
    setSelecting(false)
  }

  const remove = async () => {
    if (!deleting) return
    const result = await questionsApi.bulkRemove(course.id, deleting)
    toast(deleting.length === 1 ? "Soal dihapus." : `${result.deleted} soal dihapus.`)
    stopSelecting()
    reload()
  }

  const clearFilters = () => {
    setSelected(new Set())
    setSearch("")
    setParams(new URLSearchParams(), { replace: true })
  }

  return (
    <Page>
      <PageHeader
        title="Bank Soal"
        actions={
          <Button onClick={openCreate}>
            <Plus aria-hidden="true" />
            Tambah soal
          </Button>
        }
      />
      <Panel>
        <PanelToolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Cari teks soal" />
          <div className="w-full sm:w-44">
            <SelectField
              id="filter-topic"
              aria-label="Filter topik"
              placeholder="Semua topik"
              options={sources.topics}
              value={filters.topic_id}
              onChange={(event) => setFilters({ topic_id: event.target.value })}
            />
          </div>
          <div className="w-full sm:w-44">
            <SelectField
              id="filter-material"
              aria-label="Filter materi"
              placeholder="Semua materi"
              options={sources.materials}
              value={filters.material_id}
              onChange={(event) => setFilters({ material_id: event.target.value })}
            />
          </div>
          <div className="w-full sm:w-40">
            <SelectField
              id="filter-type"
              aria-label="Filter tipe soal"
              placeholder="Semua tipe"
              options={toOptions(QUESTION_TYPE_LABELS)}
              value={filters.question_type}
              onChange={(event) => setFilters({ question_type: event.target.value })}
            />
          </div>
          <div className="w-full sm:w-36">
            <SelectField
              id="filter-difficulty"
              aria-label="Filter tingkat kesulitan"
              placeholder="Semua tingkat"
              options={toOptions(DIFFICULTY_LABELS)}
              value={filters.difficulty}
              onChange={(event) => setFilters({ difficulty: event.target.value })}
            />
          </div>
          <div className="w-full sm:w-36">
            <SelectField
              id="filter-source"
              aria-label="Filter sumber"
              placeholder="Semua sumber"
              options={toOptions(SOURCE_LABELS)}
              value={filters.source}
              onChange={(event) => setFilters({ source: event.target.value })}
            />
          </div>
          {filtered && (
            <Button variant="ghost" onClick={clearFilters}>
              <FilterX aria-hidden="true" />
              Hapus filter
            </Button>
          )}
        </PanelToolbar>
        <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-line-subtle bg-surface-muted px-5 py-2">
          {selecting && (
            <SelectCheckbox
              label="Pilih semua soal di halaman ini"
              checked={pageSelected}
              indeterminate={pagePartly}
              onChange={togglePage}
            />
          )}
          <span className="type-label text-fg-secondary tabular-nums">{data ? `${total} soal` : "Memuat…"}</span>
          <div className="ml-auto">
            {selecting ? (
              <div className="flex animate-fade-in items-center gap-2">
                <span className="type-label whitespace-nowrap text-fg-secondary tabular-nums">
                  {selected.size} dipilih
                </span>
                <Button
                  onClick={() => setDeleting([...selected])}
                  disabled={selected.size === 0}
                  className="bg-danger-600 text-white hover:bg-danger-700"
                >
                  <Trash2 aria-hidden="true" />
                  Hapus
                </Button>
                <Button variant="outline" onClick={stopSelecting}>
                  Batal
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setSelecting(true)} disabled={items.length === 0}>
                <ListChecks aria-hidden="true" />
                Pilih
              </Button>
            )}
          </div>
        </div>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={FilterX}
              title="Tidak ada soal yang cocok"
              description="Ubah kata kunci atau filter."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Hapus filter
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={FileQuestion}
              title="Bank soal masih kosong"
              description="Tambahkan soal secara manual atau terima soal dari Generasi Soal."
              action={
                <Button onClick={openCreate}>
                  <Plus aria-hidden="true" />
                  Tambah soal
                </Button>
              }
            />
          )
        ) : (
          <>
            <ul className="divide-y divide-line-subtle">
              {items.map((question) => (
                <li
                  key={question.id}
                  className={`flex items-start gap-3 px-5 py-4 transition-colors ${selected.has(question.id) ? "bg-primary-50/60" : "hover:bg-surface-muted"}`}
                >
                  {selecting && (
                    <span className="pt-0.5">
                      <SelectCheckbox
                        label="Pilih soal"
                        checked={selected.has(question.id)}
                        onChange={() => toggle(question.id)}
                      />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <QuestionBadges question={question} />
                    <Link
                      to={`/courses/${course.id}/bank/${question.id}`}
                      className="mt-2 line-clamp-2 type-label whitespace-pre-line text-fg hover:text-primary-700 hover:underline"
                    >
                      <MathText text={question.question_text} />
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 type-caption text-fg-muted">
                      <span className="inline-flex items-center gap-1.5">
                        Topik: <SourceName label={topicLabel(question)} />
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        Materi: <SourceName label={materialLabel(question)} />
                      </span>
                    </div>
                  </div>
                  <RowActions
                    name="soal"
                    primary={{ label: "Ubah", icon: Pencil, onClick: () => openEdit(question) }}
                    actions={[
                      { label: "Hapus soal", icon: Trash2, danger: true, onSelect: () => setDeleting([question.id]) },
                    ]}
                  />
                </li>
              ))}
            </ul>
            <div className="border-t border-line">
              <Pagination
                page={filters.page}
                pages={pages}
                start={(filters.page - 1) * PAGE_SIZE}
                shown={items.length}
                total={total}
                onChange={(page) => setFilters({ page })}
              />
            </div>
          </>
        )}
      </Panel>
      <QuestionFormModal
        open={formOpen}
        courseId={course.id}
        question={editing}
        topics={sources.topics}
        materials={sources.materials}
        onClose={() => setFormOpen(false)}
        onSaved={saved}
      />
      <ConfirmDialog
        open={deleting !== null}
        title={deleting && deleting.length > 1 ? `Hapus ${deleting.length} soal?` : "Hapus soal ini?"}
        description="Ujian yang sudah dibuat tetap menyimpan salinan soalnya."
        consequences={[
          `${deleting && deleting.length > 1 ? `${deleting.length} soal terpilih` : "Soal ini"} dihapus permanen dari bank soal.`,
          "Soal dikeluarkan dari paket soal yang memuatnya.",
        ]}
        requirePhrase={(deleting?.length ?? 0) >= 5}
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </Page>
  )
}
