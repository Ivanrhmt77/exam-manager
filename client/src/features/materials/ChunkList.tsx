import type { Chunk } from "@/features/materials/materials"

export default function ChunkList({ chunks }: { chunks: Chunk[] }) {
  return (
    <ol className="space-y-2">
      {chunks.map((chunk) => (
        <li key={chunk.id} className="rounded-md border border-line bg-surface p-3">
          <p className="type-label-sm text-fg-muted">
            {[
              `Potongan ${chunk.position}`,
              chunk.page_number ? `hlm. ${chunk.page_number}` : null,
              `${chunk.token_count} token`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-1 type-caption whitespace-pre-wrap text-fg">{chunk.content}</p>
        </li>
      ))}
    </ol>
  )
}
