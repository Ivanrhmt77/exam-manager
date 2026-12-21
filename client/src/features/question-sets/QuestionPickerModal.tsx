import { useEffect, useState } from "react"
import { FileQuestion, FilterX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { pageCount } from "@/lib/pagination"
import { useAsync } from "@/lib/useAsync"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import FormField from "@/shared/FormField"
import Modal, { ModalBody, ModalFooter } from "@/shared/Modal"
import Pagination from "@/shared/Pagination"
import SearchInput from "@/shared/SearchInput"
import SelectField from "@/shared/SelectField"
import { questionsApi } from "@/features/questions/api"
import { QuestionBadges } from "@/features/questions/QuestionMeta"
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  toOptions,
  topicLabel,
  type Question,
} from "@/features/questions/questions"
import { itemFromBank, pointsError, type EditorItem } from "@/features/question-sets/questionSets"
import MathText from "@/shared/MathText"

const PAGE_SIZE = 10

type Choice = { value: string; label: string }

type QuestionPickerModalProps = {
  open: boolean
  courseId: string
  topics: Choice[]
  added: Set<string>
  onClose: () => void
  onAdd: (items: EditorItem[]) => void
}

type PickerFilters = { q: string; topic_id: string; question_type: string; difficulty: string; page: number }

const EMPTY_FILTERS: PickerFilters = { q: "", topic_id: "", question_type: "", difficulty: "", page: 1 }

export default function QuestionPickerModal({ open, courseId, topics, added, onClose, onAdd }: QuestionPickerModalProps) {
  const [filters, setFilters] = useState<PickerFilters>(EMPTY_FILTERS)
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<Map<string, Question>>(new Map())
  const [points, setPoints] = useState("10")
  const params: Record<string, string | number> = { page: filters.page, page_size: PAGE_SIZE }
  if (filters.q.trim()) params.q = filters.q.trim()
  if (filters.topic_id) params.topic_id = filters.topic_id
  if (filters.question_type) params.question_type = filters.question_type
  if (filters.difficulty) params.difficulty = filters.difficulty
  const { data, error, loading, reload } = useAsync(
    () => (open ? questionsApi.list(courseId, params) : Promise.resolve(null)),
    [open, courseId, JSON.stringify(params)],
  )
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const filtered = Boolean(filters.q.trim() || filters.topic_id || filters.question_type || filters.difficulty)
  const pointsProblem = pointsError(points)

  useEffect(() => {
    if (!open) return
    setFilters(EMPTY_FILTERS)
    setSearch("")
    setSelected(new Map())
  }, [open])

  useEffect(() => {
    if (search.trim() === filters.q.trim()) return
    const timer = setTimeout(() => setFilters((current) => ({ ...current, q: search, page: 1 })), 300)
    return () => clearTimeout(timer)
  }, [search, filters.q])

  const setFilter = (patch: Partial<PickerFilters>) => setFilters((current) => ({ ...current, page: 1, ...patch }))

  const toggle = (question: Question) =>
    setSelected((current) => {
      const next = new Map(current)
      if (next.has(question.id)) next.delete(question.id)
      else next.set(question.id, question)
      return next
    })

  const submit = () => {
    if (pointsProblem || selected.size === 0) return
    onAdd(
      [...selected.values()].map((question) =>
        itemFromBank(
          {
            question_id: question.id,
            question_type: question.question_type,
            difficulty: question.difficulty,
            topic_name: topicLabel(question)?.name ?? null,
            question_text: question.question_text,
          },
          points,
        ),
      ),
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tambah soal dari bank soal"
      description="Paket soal merujuk soal di bank soal, jadi perubahan soal di bank langsung terlihat di paket."
      size="lg"
    >
      <ModalBody className="gap-3">
        <div className="flex flex-wrap gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari teks soal" />
          <div className="w-full sm:w-44">
            <SelectField
              id="picker-topic"
              aria-label="Filter topik"
              placeholder="Semua topik"
              options={topics}
              value={filters.topic_id}
              onChange={(event) => setFilter({ topic_id: event.target.value })}
            />
          </div>
          <div className="w-full sm:w-40">
            <SelectField
              id="picker-type"
              aria-label="Filter tipe soal"
              placeholder="Semua tipe"
              options={toOptions(QUESTION_TYPE_LABELS)}
              value={filters.question_type}
              onChange={(event) => setFilter({ question_type: event.target.value })}
            />
          </div>
          <div className="w-full sm:w-36">
            <SelectField
              id="picker-difficulty"
              aria-label="Filter tingkat kesulitan"
              placeholder="Semua tingkat"
              options={toOptions(DIFFICULTY_LABELS)}
              value={filters.difficulty}
              onChange={(event) => setFilter({ difficulty: event.target.value })}
            />
          </div>
        </div>
        <div className="rounded-lg border border-neutral-200">
          {loading && !data ? (
            <LoadingRows rows={4} />
          ) : error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : items.length === 0 ? (
            filtered ? (
              <EmptyState icon={FilterX} title="Tidak ada soal yang cocok" description="Ubah kata kunci atau filter." />
            ) : (
              <EmptyState
                icon={FileQuestion}
                title="Bank soal masih kosong"
                description="Tambahkan soal di halaman Bank Soal atau terima soal hasil generasi AI."
              />
            )
          ) : (
            <>
              <ul className="divide-y divide-neutral-100">
                {items.map((question) => {
                  const inExam = added.has(question.id)
                  return (
                    <li key={question.id}>
                      <label
                        className={`flex items-start gap-3 px-4 py-3 ${inExam ? "opacity-60" : "cursor-pointer hover:bg-neutral-50"}`}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 size-4 shrink-0 accent-primary-600"
                          checked={inExam || selected.has(question.id)}
                          disabled={inExam}
                          onChange={() => toggle(question)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <QuestionBadges question={question} />
                            {inExam && <span className="type-body-sm text-neutral-500">sudah di paket</span>}
                          </span>
                          <span className="mt-1.5 line-clamp-2 type-body-md whitespace-pre-line text-neutral-900">
                            <MathText text={question.question_text} />
                          </span>
                          <span className="mt-1 block type-body-sm text-neutral-500">
                            Topik: {topicLabel(question)?.name ?? "-"}
                          </span>
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
              <div className="border-t border-neutral-200">
                <Pagination
                  page={filters.page}
                  pages={pageCount(total, PAGE_SIZE)}
                  start={(filters.page - 1) * PAGE_SIZE}
                  shown={items.length}
                  total={total}
                  onChange={(page) => setFilters((current) => ({ ...current, page }))}
                />
              </div>
            </>
          )}
        </div>
        <div className="sm:w-48">
          <FormField
            id="picker-points"
            label="Bobot tiap soal"
            inputMode="decimal"
            value={points}
            onChange={(event) => setPoints(event.target.value)}
            error={pointsProblem ?? undefined}
            hint="Bobot dapat diubah per soal setelah ditambahkan."
          />
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button onClick={submit} disabled={selected.size === 0 || Boolean(pointsProblem)}>
          Tambahkan {selected.size > 0 ? `${selected.size} soal` : "soal"}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
