import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { FileQuestion, FilterX, ListChecks, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { pageCount } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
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
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const items = data?.items ?? []
  const pageSelected = items.length > 0 && items.every((question) => selected.has(question.id))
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
    setSelecting(false)
    setSelected(new Set())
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
    <div className="space-y-5 p-6">
      <PageHeader
        title="Bank Soal"
        description={`${course.code} · ${course.name}`}
        actions={
          <>
            {total > 0 && !selecting && (
              <Button variant="outline" onClick={() => setSelecting(true)}>
                <ListChecks aria-hidden="true" />
                Pilih
              </Button>
            )}
            <Button onClick={openCreate}>
              <Plus aria-hidden="true" />
              Tambah soal
            </Button>
          </>
        }
      />
      {selecting && (
        <Panel className="flex min-h-14 flex-wrap items-center gap-3 px-5 py-2.5">
          <label className="flex cursor-pointer items-center gap-3 type-label-lg text-neutral-700">
            <input
              type="checkbox"
              className="size-4 accent-primary-600"
              checked={pageSelected}
              disabled={items.length === 0}
              onChange={togglePage}
            />
            Pilih semua di halaman ini
          </label>
          <span className="type-body-sm text-neutral-500">{selected.size} dipilih</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setDeleting([...selected])}
              disabled={selected.size === 0}
              className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
            >
              <Trash2 aria-hidden="true" />
              Hapus terpilih ({selected.size})
            </Button>
            <Button variant="outline" onClick={stopSelecting}>
              Batal
            </Button>
          </div>
        </Panel>
      )}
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
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={FilterX}
              title="Tidak ada soal yang cocok"
              description="Ubah kata kunci atau filter untuk melihat soal lain."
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
              description="Tambahkan soal secara manual. Soal hasil generasi AI yang Anda terima juga masuk ke sini."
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
            <ul className="divide-y divide-neutral-100">
              {items.map((question) => (
                <li key={question.id} className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-neutral-50">
                  {selecting && (
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0 accent-primary-600"
                      checked={selected.has(question.id)}
                      onChange={() => toggle(question.id)}
                      aria-label="Pilih soal"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <QuestionBadges question={question} />
                    <Link
                      to={`/courses/${course.id}/bank/${question.id}`}
                      className="mt-2 line-clamp-2 type-body-md whitespace-pre-line text-neutral-900 hover:text-primary-700 hover:underline"
                    >
                      <MathText text={question.question_text} />
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 type-body-sm text-neutral-500">
                      <span className="inline-flex items-center gap-1.5">
                        Topik: <SourceName label={topicLabel(question)} />
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        Materi: <SourceName label={materialLabel(question)} />
                      </span>
                    </div>
                  </div>
                  {!selecting && (
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="icon-sm" onClick={() => openEdit(question)} aria-label="Ubah soal" title="Ubah">
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => setDeleting([question.id])} aria-label="Hapus soal" title="Hapus">
                      <Trash2 className="text-danger-600" aria-hidden="true" />
                    </Button>
                  </div>
                  )}
                </li>
              ))}
            </ul>
            <div className="border-t border-neutral-200">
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
        title={deleting && deleting.length > 1 ? `Hapus ${deleting.length} soal` : "Hapus soal"}
        description={`${deleting && deleting.length > 1 ? `${deleting.length} soal terpilih` : "Soal ini"} akan dihapus permanen dari bank soal dan dikeluarkan dari paket soal yang memuatnya. Ujian yang sudah dibuat tetap menyimpan salinannya. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
