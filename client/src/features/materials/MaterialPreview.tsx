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
          title="Preview materi"
          unavailableDescription="Preview file ini gagal dibuat. Download file untuk melihat isinya, atau tekan Proses ulang."
        />
      ) : (
        <EmptyState
          icon={Hourglass}
          title="Preview belum tersedia"
          description={
            material.status === "failed"
              ? "Materi gagal diproses. Preview muncul setelah materi berhasil diproses ulang."
              : "Preview muncul setelah materi selesai diproses."
          }
        />
      )}
    </Panel>
  )
}
