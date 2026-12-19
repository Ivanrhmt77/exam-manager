import { useMemo, useState, type ReactNode } from "react"
import { Link } from "react-router"
import { ChevronDown, ChevronRight, Eraser, ListChecks, Tags, Trash2 } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import PageHeader from "@/shared/PageHeader"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { topicsApi, type TopicDetail } from "@/features/topics/api"
import TopicActions from "@/features/topics/TopicActions"
import TopicMaterials from "@/features/topics/TopicMaterials"
import { emptyTopicIds, linkedMaterialCount, questionCount } from "@/features/topics/topics"
import { useTopicDialogs } from "@/features/topics/useTopicDialogs"

type PendingDelete = { ids: string[]; title: string; description: ReactNode; done: (deleted: number) => string }

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <span>
      <span className="type-label-lg text-neutral-900 tabular-nums">{value}</span> {label}
    </span>
  )
}

function DeleteDescription({ targets }: { targets: TopicDetail[] }) {
  const materials = linkedMaterialCount(targets)
  const questions = questionCount(targets)
  return (
    <>
      {targets.length === 1 ? (
        <>
          Topik <strong>{targets[0].name}</strong> akan dihapus permanen.
        </>
      ) : (
        <>{targets.length} topik akan dihapus permanen.</>
      )}{" "}
      {materials === 0
        ? "Tidak ada materi yang memakai topik ini."
        : `Topik ini juga dihapus dari ${materials} materi beserta chunk-nya, sehingga bagian materi tersebut tidak lagi dipakai untuk membuat soal. File materi tidak berubah; gunakan Atur ulang topik di halaman materi untuk membuat topiknya kembali.`}
      {questions > 0 && ` ${questions} soal di bank soal tetap ada dan diberi tanda "topik dihapus".`}
    </>
  )
}

export default function TopicsPage() {
  const course = useCourse()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => topicsApi.list(course.id), [course.id])
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [pending, setPending] = useState<PendingDelete | null>(null)
  const topics = useMemo(() => data ?? [], [data])
  const actions = useTopicDialogs(topics, reload)
  const picked = topics.filter((topic) => selected.has(topic.id))
  const emptyIds = emptyTopicIds(topics)
  const allSelected = topics.length > 0 && picked.length === topics.length

  const toggleIn = (setter: typeof setSelected, id: string) =>
    setter((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const stopSelecting = () => {
    setSelecting(false)
    setSelected(new Set())
  }

  const askDelete = (targets: TopicDetail[], done: PendingDelete["done"]) =>
    setPending({
      ids: targets.map((topic) => topic.id),
      title: targets.length === 1 ? "Hapus topik" : `Hapus ${targets.length} topik`,
      description: <DeleteDescription targets={targets} />,
      done,
    })

  const remove = async () => {
    if (!pending) return
    const result = await topicsApi.bulkRemove(course.id, pending.ids)
    toast(pending.done(result.deleted))
    stopSelecting()
    reload()
  }

  return (
    <div className="space-y-5 p-6">
      <PageHeader title="Topik" description={`${course.code} · ${course.name}`} />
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
            description="Topik dibuat otomatis saat materi diunggah dan diproses."
            action={
              <Link to={`/courses/${course.id}/materials`} className={buttonVariants({ variant: "outline" })}>
                Buka Materi
              </Link>
            }
          />
        </Panel>
      ) : (
        <>
          <p className="type-body-md text-neutral-500">
            Topik dibuat dari materi yang diunggah; topik dengan nama sama dari beberapa materi menjadi satu topik. Ubah nama,
            gabungkan topik yang sama, atau pisahkan materi menjadi topik baru. Untuk mengubah pembagian topik sebuah materi,
            gunakan <span className="type-label-lg">Atur ulang topik</span> di halaman materi.
          </p>
          <Panel className="flex min-h-14 flex-wrap items-center gap-3 px-5 py-2.5">
            {selecting ? (
              <>
                <label className="flex cursor-pointer items-center gap-3 type-label-lg text-neutral-700">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary-600"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? new Set() : new Set(topics.map((topic) => topic.id)))}
                  />
                  Pilih semua
                </label>
                <span className="type-body-sm text-neutral-500">{picked.length} dipilih</span>
                <div className="ml-auto flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => askDelete(picked, (deleted) => `${deleted} topik dihapus.`)}
                    disabled={picked.length === 0}
                    className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
                  >
                    <Trash2 aria-hidden="true" />
                    Hapus terpilih ({picked.length})
                  </Button>
                  <Button variant="outline" onClick={stopSelecting}>
                    Batal
                  </Button>
                </div>
              </>
            ) : (
              <>
                <span className="type-body-sm text-neutral-500">{topics.length} topik</span>
                <div className="ml-auto flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      askDelete(
                        topics.filter((topic) => emptyIds.includes(topic.id)),
                        (deleted) => `${deleted} topik tanpa materi dihapus.`,
                      )
                    }
                    disabled={emptyIds.length === 0}
                  >
                    <Eraser aria-hidden="true" />
                    Hapus topik tanpa materi ({emptyIds.length})
                  </Button>
                  <Button variant="outline" onClick={() => setSelecting(true)}>
                    <ListChecks aria-hidden="true" />
                    Pilih
                  </Button>
                </div>
              </>
            )}
          </Panel>
          <ul className="space-y-3">
            {topics.map((topic) => {
              const open = expanded.has(topic.id)
              const empty = topic.material_count === 0
              return (
                <li key={topic.id}>
                  <Panel>
                    <div className="flex flex-wrap items-start gap-3 px-5 py-4">
                      {selecting && (
                        <input
                          type="checkbox"
                          className="mt-1.5 size-4 shrink-0 accent-primary-600"
                          checked={selected.has(topic.id)}
                          onChange={() => toggleIn(setSelected, topic.id)}
                          aria-label={`Pilih ${topic.name}`}
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => toggleIn(setExpanded, topic.id)}
                        aria-expanded={open}
                        disabled={empty}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left disabled:cursor-default"
                      >
                        {open ? (
                          <ChevronDown className="mt-1 size-4 shrink-0 text-neutral-500" aria-hidden="true" />
                        ) : (
                          <ChevronRight
                            className={`mt-1 size-4 shrink-0 ${empty ? "text-neutral-200" : "text-neutral-500"}`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="type-title-md text-neutral-900">{topic.name}</span>
                            {empty && <Badge>Tidak ada di materi mana pun</Badge>}
                            {topic.merged.length > 0 && <Badge tone="primary">Gabungan {topic.merged.length + 1} segmen</Badge>}
                          </span>
                          {topic.description && (
                            <span className="mt-1 block type-body-sm text-neutral-500">{topic.description}</span>
                          )}
                          <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 type-body-sm text-neutral-500">
                            <Stat value={topic.material_count} label="materi" />
                            <Stat value={topic.chunk_count} label="chunk" />
                            <Stat value={topic.question_count} label="soal" />
                          </span>
                        </span>
                      </button>
                      {!selecting && (
                        <TopicActions
                          topic={topic}
                          topicCount={topics.length}
                          onEdit={() => actions.edit(topic)}
                          onMerge={() => actions.merge(topic)}
                          onSplit={() => actions.split(topic)}
                          onDelete={() => askDelete([topic], () => "Topik dihapus.")}
                        />
                      )}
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
      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? "Hapus topik"}
        description={pending?.description}
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setPending(null)}
      />
    </div>
  )
}
