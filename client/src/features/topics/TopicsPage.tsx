import { useMemo, useState } from "react"
import { Link } from "react-router"
import { ChevronDown, ChevronRight, Eraser, Tags } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { SelectCheckbox, SelectionControls, useSelection } from "@/shared/selection"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { topicsApi, type TopicDetail } from "@/features/topics/api"
import TopicActions from "@/features/topics/TopicActions"
import TopicMaterials from "@/features/topics/TopicMaterials"
import { emptyTopicIds, linkedMaterialCount, questionCount } from "@/features/topics/topics"
import { useTopicDialogs } from "@/features/topics/useTopicDialogs"

type PendingDelete = { targets: TopicDetail[]; done: (deleted: number) => string }

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <span>
      <span className="type-label text-fg-secondary tabular-nums">{value}</span> {label}
    </span>
  )
}

function deleteConsequences(targets: TopicDetail[]) {
  const materials = linkedMaterialCount(targets)
  const questions = questionCount(targets)
  return [
    `${targets.length === 1 ? "Topik ini" : `${targets.length} topik`} dihapus permanen.`,
    ...(materials > 0
      ? [
          `Bagian ${materials} materi yang memakai topik ini beserta potongan teksnya ikut terhapus, sehingga tidak lagi dipakai untuk membuat soal. File materi tidak berubah.`,
        ]
      : []),
    ...(questions > 0 ? [`${questions} soal di bank soal tetap ada dengan tanda "topik dihapus".`] : []),
  ]
}

export default function TopicsPage() {
  const course = useCourse()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => topicsApi.list(course.id), [course.id])
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [pending, setPending] = useState<PendingDelete | null>(null)
  const topics = useMemo(() => data ?? [], [data])
  const actions = useTopicDialogs(topics, reload)
  const selection = useSelection(topics)
  const emptyIds = emptyTopicIds(topics)

  const toggleExpanded = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const askDelete = (targets: TopicDetail[], done: PendingDelete["done"]) => setPending({ targets, done })

  const remove = async () => {
    if (!pending) return
    const result = await topicsApi.bulkRemove(
      course.id,
      pending.targets.map((topic) => topic.id),
    )
    toast(pending.done(result.deleted))
    selection.clear()
    reload()
  }

  return (
    <Page>
      <PageHeader
        title="Topik"
        description="Topik berasal dari materi yang di-upload. Topik bernama sama dari beberapa materi menjadi satu topik."
      />
      <Panel>
        <div className="flex min-h-14 flex-wrap items-center gap-3 px-5 py-2.5">
          {selection.active && (
            <SelectCheckbox
              label="Pilih semua topik"
              checked={selection.allSelected}
              indeterminate={selection.someSelected}
              onChange={selection.toggleAll}
            />
          )}
          <span className="type-label text-fg-secondary tabular-nums">
            {data ? `${topics.length} topik` : "Memuat…"}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!selection.active && emptyIds.length > 0 && (
              <Button
                variant="outline"
                onClick={() =>
                  askDelete(
                    topics.filter((topic) => emptyIds.includes(topic.id)),
                    (deleted) => `${deleted} topik tanpa materi dihapus.`,
                  )
                }
              >
                <Eraser aria-hidden="true" />
                Hapus topik tanpa materi ({emptyIds.length})
              </Button>
            )}
            <SelectionControls
              selection={selection}
              onDelete={() => askDelete(selection.selected, (deleted) => `${deleted} topik dihapus.`)}
            />
          </div>
        </div>
      </Panel>
      {loading && !data ? (
        <Panel>
          <LoadingRows />
        </Panel>
      ) : error ? (
        <Panel>
          <ErrorState error={error} onRetry={reload} />
        </Panel>
      ) : topics.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Tags}
            title="Belum ada topik"
            description="Topik dibuat otomatis saat materi di-upload dan diproses."
            action={
              <Link to={`/courses/${course.id}/materials`} className={buttonVariants({ variant: "outline" })}>
                Buka Materi
              </Link>
            }
          />
        </Panel>
      ) : (
        <>
          <ul className="space-y-3">
            {topics.map((topic) => {
              const open = expanded.has(topic.id)
              const empty = topic.material_count === 0
              return (
                <li key={topic.id}>
                  <Panel className={selection.isSelected(topic.id) ? "border-primary-300 bg-primary-50/40" : undefined}>
                    <div className="flex flex-wrap items-start gap-3 px-5 py-4">
                      {selection.active && (
                        <span className="pt-1">
                          <SelectCheckbox
                            label={`Pilih ${topic.name}`}
                            checked={selection.isSelected(topic.id)}
                            onChange={() => selection.toggle(topic.id)}
                          />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleExpanded(topic.id)}
                        aria-expanded={open}
                        disabled={empty}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left disabled:cursor-default"
                      >
                        {open ? (
                          <ChevronDown className="mt-1 size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                        ) : (
                          <ChevronRight
                            className={`mt-1 size-4 shrink-0 ${empty ? "text-line" : "text-fg-muted"}`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="type-item-title text-fg">{topic.name}</span>
                            {empty && <Badge tone="warning">Tanpa materi</Badge>}
                            {topic.merged.length > 0 && (
                              <Badge tone="primary">Gabungan {topic.merged.length + 1} topik</Badge>
                            )}
                          </span>
                          {topic.description && (
                            <span className="mt-1 block type-caption text-fg-muted">{topic.description}</span>
                          )}
                          <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 type-caption text-fg-muted">
                            <Stat value={topic.material_count} label="materi" />
                            <Stat value={topic.chunk_count} label="potongan teks" />
                            <Stat value={topic.question_count} label="soal" />
                          </span>
                        </span>
                      </button>
                      <TopicActions
                        topic={topic}
                        topicCount={topics.length}
                        onEdit={() => actions.edit(topic)}
                        onMerge={() => actions.merge(topic)}
                        onSplit={() => actions.split(topic)}
                        onDelete={() => askDelete([topic], () => "Topik dihapus.")}
                      />
                    </div>
                    {open && !empty && <TopicMaterials courseId={course.id} topic={topic} />}
                  </Panel>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {actions.dialogs}
      {pending && (
        <ConfirmDialog
          open
          title={
            pending.targets.length === 1
              ? `Hapus topik ${pending.targets[0].name}?`
              : `Hapus ${pending.targets.length} topik?`
          }
          description={
            pending.targets.length > 1
              ? pending.targets
                  .map((topic) => topic.name)
                  .slice(0, 5)
                  .join(", ") + (pending.targets.length > 5 ? ", …" : "")
              : undefined
          }
          consequences={deleteConsequences(pending.targets)}
          requirePhrase={linkedMaterialCount(pending.targets) > 0}
          confirmLabel={pending.targets.length === 1 ? "Hapus topik" : `Hapus ${pending.targets.length} topik`}
          onConfirm={remove}
          onClose={() => setPending(null)}
        />
      )}
    </Page>
  )
}
