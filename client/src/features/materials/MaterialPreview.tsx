import { Hourglass } from "lucide-react"
import { EmptyState } from "@/shared/DataState"
import PdfPreview from "@/shared/PdfPreview"
import { Panel } from "@/shared/Table"
import { materialsApi } from "@/features/materials/api"
import type { Material } from "@/features/materials/materials"

export default function MaterialPreview({ material }: { material: Material }) {
  return (
    <Panel>
      {material.status === "ready" ? (
        <PdfPreview
          load={() => materialsApi.preview(material.id)}
          reloadKey={`${material.id}:${material.processed_at}`}
          title="Pratinjau materi"
          unavailableDescription="Pratinjau file ini gagal dibuat. Unduh file untuk melihat isinya, atau tekan Proses ulang."
        />
      ) : (
        <EmptyState
          icon={Hourglass}
          title="Pratinjau belum tersedia"
          description={
            material.status === "failed"
              ? "Materi gagal diproses. Pratinjau muncul setelah materi berhasil diproses ulang."
              : "Pratinjau muncul setelah materi selesai diproses."
          }
        />
      )}
    </Panel>
  )
}
