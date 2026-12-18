import type { Chunk } from "@/features/materials/materials"

export default function ChunkList({ chunks }: { chunks: Chunk[] }) {
  return (
    <ol className="space-y-2">
      {chunks.map((chunk) => (
        <li key={chunk.id} className="rounded-md border border-neutral-200 bg-white p-3">
          <p className="type-label-md text-neutral-500">
            {[`Chunk ${chunk.position}`, chunk.page_number ? `hlm. ${chunk.page_number}` : null, `${chunk.token_count} token`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-1 whitespace-pre-wrap type-body-sm text-neutral-800">{chunk.content}</p>
        </li>
      ))}
    </ol>
  )
}
