import { useState } from "react"
import { Link } from "react-router"
import { ChevronDown, ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import { ErrorState, LoadingRows } from "@/shared/DataState"
import ChunkList from "@/features/materials/ChunkList"
import { pageRange } from "@/features/materials/materials"
import { topicsApi, type TopicDetail } from "@/features/topics/api"

export default function TopicMaterials({ courseId, topic }: { courseId: string; topic: TopicDetail }) {
  const { data, error, loading, reload } = useAsync(() => topicsApi.chunks(topic.id), [topic.id, topic.chunk_count])
  const [shown, setShown] = useState<Set<string>>(new Set())

  const toggle = (id: string) =>
    setShown((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <ul className="divide-y divide-line-subtle border-t border-line-subtle bg-surface-muted/60">
      {topic.materials.map((material) => {
        const open = shown.has(material.material_id)
        const chunks = data?.find((item) => item.material_id === material.material_id)?.chunks ?? []
        return (
          <li key={material.material_id} className="px-5 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <Link
                  to={`/courses/${courseId}/materials/${material.material_id}`}
                  className="type-label text-fg hover:text-primary-700 hover:underline"
                >
                  {material.material_title}
                </Link>
                <p className="type-caption text-fg-muted">
                  {[pageRange(material.start_page, material.end_page), `${material.chunk_count} potongan teks`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => toggle(material.material_id)} aria-expanded={open}>
                {open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
                {open ? "Tutup isi" : "Lihat isi"}
              </Button>
            </div>
            {open && (
              <div className="mt-3">
                {error ? (
                  <ErrorState error={error} onRetry={reload} />
                ) : loading && !data ? (
                  <LoadingRows rows={2} />
                ) : (
                  <ChunkList chunks={chunks} />
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
