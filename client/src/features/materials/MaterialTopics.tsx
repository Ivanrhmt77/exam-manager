import { useState } from "react"
import { Link } from "react-router"
import { ChevronDown, ChevronRight, Tags } from "lucide-react"
import Badge from "@/shared/Badge"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel } from "@/shared/Table"
import ChunkList from "@/features/materials/ChunkList"
import { pageRange, type Material, type MaterialTopic } from "@/features/materials/materials"
import type { TopicDetail } from "@/features/topics/api"
import TopicActions from "@/features/topics/TopicActions"
import { otherMaterialCount } from "@/features/topics/topics"
import { useTopicDialogs } from "@/features/topics/useTopicDialogs"

type MaterialTopicsProps = {
  material: Material
  courseId: string
  parts: MaterialTopic[] | null
  topics: TopicDetail[]
  error: unknown
  loading: boolean
  onRetry: () => void
  onChanged: () => void
}

export default function MaterialTopics({
  material,
  courseId,
  parts,
  topics,
  error,
  loading,
  onRetry,
  onChanged,
}: MaterialTopicsProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const actions = useTopicDialogs(topics, onChanged)

  if (material.status !== "ready") return null

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <Panel>
      <div className="border-b border-line-subtle px-5 py-4">
        <h2 className="type-section-title text-fg">Topik</h2>
        <p className="mt-0.5 type-caption text-fg-muted">Berurutan sesuai isi materi.</p>
      </div>
      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : loading && !parts ? (
        <LoadingRows rows={3} />
      ) : !parts || parts.length === 0 ? (
        <EmptyState
          icon={Tags}
          title="Belum ada topik"
          description="Gunakan Lainnya → Atur ulang topik untuk membuat topik materi ini."
        />
      ) : (
        <ul className="divide-y divide-line-subtle">
          {parts.map((part) => {
            const open = expanded.has(part.id)
            const topic = topics.find((item) => item.id === part.topic.id)
            const others = otherMaterialCount(topic, material.id)
            return (
              <li key={part.id}>
                <div className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <button
                    type="button"
                    onClick={() => toggle(part.id)}
                    aria-expanded={open}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                  >
                    {open ? (
                      <ChevronDown className="mt-1 size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="mt-1 size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                    )}
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="type-label text-fg">
                          {part.position}. {part.topic.name}
                        </span>
                        {topic && topic.merged.length > 0 && (
                          <Badge tone="primary">Gabungan {topic.merged.length + 1} topik</Badge>
                        )}
                      </span>
                      <span className="block type-caption text-fg-muted">
                        {[pageRange(part.start_page, part.end_page), `${part.chunks.length} potongan teks`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </button>
                  {others > 0 && (
                    <Link to={`/courses/${courseId}/topics`} className="type-caption text-primary-700 hover:underline">
                      Juga di {others} materi lain
                    </Link>
                  )}
                  {topic && (
                    <TopicActions
                      topic={topic}
                      topicCount={topics.length}
                      onEdit={() => actions.edit(topic)}
                      onMerge={() => actions.merge(topic)}
                      onSplit={() => actions.split(topic)}
                    />
                  )}
                </div>
                {open && (
                  <div className="border-t border-line-subtle bg-surface-muted/60 px-5 py-3">
                    <ChunkList chunks={part.chunks} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {actions.dialogs}
    </Panel>
  )
}
