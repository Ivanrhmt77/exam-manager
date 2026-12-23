import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { Sparkles, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import RowActions from "@/shared/RowActions"
import {
  BulkDeleteDialog,
  SelectAllCell,
  SelectCell,
  SelectionControls,
  deleteEach,
  useSelection,
} from "@/shared/selection"
import { useToast } from "@/shared/Toast"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { generationApi } from "@/features/generation/api"
import GenerateModal from "@/features/generation/GenerateModal"
import GenerationStatusBadge from "@/features/generation/GenerationStatusBadge"
import {
  durationSeconds,
  formatDuration,
  isRunning,
  pendingCount,
  materialName,
  topicNames,
  type Generation,
} from "@/features/generation/generation"
import { formatDateTime, usePolling } from "@/features/materials/materials"
import { DIFFICULTY_LABELS, QUESTION_TYPE_LABELS } from "@/features/questions/questions"
import Pagination, { usePaged } from "@/shared/Pagination"

const CONSEQUENCES = [
  "Soal yang belum diterima atau sudah ditolak ikut terhapus.",
  "Soal yang sudah diterima tetap ada di bank soal.",
]

const finished = (generation: Generation) => !isRunning(generation.status)

export default function GenerationsPage() {
  const course = useCourse()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useAsync(() => generationApi.list(course.id), [course.id])
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<Generation | null>(null)
  const [bulk, setBulk] = useState<Generation[] | null>(null)
  const toast = useToast()
  const generations = data ?? []
  const selection = useSelection(generations, finished)
  const pager = usePaged(generations)

  usePolling(
    generations.some((generation) => isRunning(generation.status)),
    reload,
  )

  const created = (generation: Generation) => {
    setFormOpen(false)
    navigate(`/courses/${course.id}/generations/${generation.id}`)
  }

  const createButton = (
    <Button onClick={() => setFormOpen(true)}>
      <Sparkles aria-hidden="true" />
      Buat soal dengan AI
    </Button>
  )
  const label = (generation: Generation) => `${materialName(generation)} · ${formatDateTime(generation.created_at)}`

  return (
    <Page>
      <PageHeader
        title="Generasi Soal"
        description="Soal buatan AI masuk ke bank soal setelah Anda terima."
        actions={createButton}
      />
      <Panel>
        <PanelToolbar>
          <span className="type-label text-fg-secondary tabular-nums">
            {data ? `${generations.length} riwayat generasi` : "Memuat…"}
          </span>
          <div className="ml-auto">
            <SelectionControls selection={selection} onDelete={() => setBulk(selection.selected)} />
          </div>
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : generations.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="Belum ada generasi soal"
            description="Pilih materi, tipe soal, dan jumlah soal. Anda memeriksa setiap soal sebelum masuk ke bank soal."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={selection} label="Pilih semua riwayat generasi" />
                  <Th>Materi dan topik</Th>
                  <Th>Tipe · Kesulitan</Th>
                  <Th>Status</Th>
                  <Th>Hasil</Th>
                  <Th>Dibuat</Th>
                  <Th>
                    <span className="sr-only">Aksi</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {pager.items.map((generation) => {
                  const waiting = pendingCount(generation)
                  return (
                    <Tr key={generation.id} selected={selection.isSelected(generation.id)}>
                      <SelectCell selection={selection} item={generation} label={`Pilih ${label(generation)}`} />
                      <Td className="max-w-72">
                        <Link
                          to={`/courses/${course.id}/generations/${generation.id}`}
                          className="line-clamp-1 type-label text-fg hover:text-primary-700 hover:underline"
                        >
                          {materialName(generation)}
                        </Link>
                        <span className="line-clamp-1 type-caption text-fg-muted">{topicNames(generation)}</span>
                      </Td>
                      <Td>
                        {QUESTION_TYPE_LABELS[generation.question_type]} · {DIFFICULTY_LABELS[generation.difficulty]}
                      </Td>
                      <Td>
                        <GenerationStatusBadge generation={generation} />
                      </Td>
                      <Td className="tabular-nums">
                        {generation.candidate_count === 0 ? (
                          <span className="text-fg-muted">{generation.question_count} diminta</span>
                        ) : (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            {generation.accepted_count}/{generation.candidate_count} diterima
                            {waiting > 0 && <Badge tone="warning">{waiting} perlu di-review</Badge>}
                          </span>
                        )}
                      </Td>
                      <Td className="text-fg-muted tabular-nums">
                        {formatDateTime(generation.created_at)}
                        <span className="block type-caption">{formatDuration(durationSeconds(generation))}</span>
                      </Td>
                      <Td>
                        <RowActions
                          name={label(generation)}
                          actions={[
                            {
                              label: "Hapus riwayat",
                              icon: Trash2,
                              danger: true,
                              disabled: isRunning(generation.status),
                              onSelect: () => setDeleting(generation),
                            },
                          ]}
                        />
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </Table>
            <Pagination {...pager.props} />
          </>
        )}
      </Panel>
      {deleting && (
        <ConfirmDialog
          open
          title="Hapus riwayat generasi?"
          description={label(deleting)}
          consequences={CONSEQUENCES}
          confirmLabel="Hapus riwayat"
          onConfirm={async () => {
            await generationApi.remove(deleting.id)
            toast("Riwayat generasi dihapus.")
            selection.clear()
            reload()
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      <BulkDeleteDialog
        items={bulk}
        noun="riwayat generasi"
        nameOf={label}
        consequences={CONSEQUENCES}
        run={(items, progress) =>
          deleteEach(items, label, (generation) => generationApi.remove(generation.id), progress)
        }
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          if (outcome.deleted > 0) toast(`${outcome.deleted} riwayat generasi dihapus.`)
          selection.clear()
          reload()
        }}
      />
      <GenerateModal open={formOpen} courseId={course.id} onClose={() => setFormOpen(false)} onCreated={created} />
    </Page>
  )
}
