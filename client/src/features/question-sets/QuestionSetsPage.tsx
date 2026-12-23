import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { Layers, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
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
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { formatDateTime } from "@/features/materials/materials"
import { questionSetsApi } from "@/features/question-sets/api"
import QuestionSetFormModal from "@/features/question-sets/QuestionSetFormModal"
import { formatPoints, type QuestionSet, type QuestionSetSummary } from "@/features/question-sets/questionSets"
import Pagination, { usePaged } from "@/shared/Pagination"

const CONSEQUENCES = [
  "Soal di bank soal tidak ikut terhapus.",
  "Ujian yang sudah dibuat dari paket ini tetap ada beserta salinan soalnya.",
]

export default function QuestionSetsPage() {
  const course = useCourse()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => questionSetsApi.list(course.id), [course.id])
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<QuestionSetSummary | null>(null)
  const [bulk, setBulk] = useState<QuestionSetSummary[] | null>(null)
  const sets = data ?? []
  const selection = useSelection(sets)
  const pager = usePaged(sets)
  const detailPath = (id: string) => `/courses/${course.id}/question-sets/${id}`

  const created = (questionSet: QuestionSet) => {
    setFormOpen(false)
    navigate(detailPath(questionSet.id))
  }

  const createButton = (
    <Button onClick={() => setFormOpen(true)}>
      <Plus aria-hidden="true" />
      Buat paket soal
    </Button>
  )

  return (
    <Page>
      <PageHeader
        title="Paket Soal"
        description="Kumpulan soal dari bank soal yang dapat dipakai berulang untuk ujian."
        actions={createButton}
      />
      <Panel>
        <PanelToolbar>
          <span className="type-label text-fg-secondary tabular-nums">
            {data ? `${sets.length} paket soal` : "Memuat…"}
          </span>
          <div className="ml-auto">
            <SelectionControls selection={selection} onDelete={() => setBulk(selection.selected)} />
          </div>
        </PanelToolbar>
        {loading && !data ? (
          <LoadingRows />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : sets.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="Belum ada paket soal"
            description="Susun paket dari bank soal secara manual atau otomatis."
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <SelectAllCell selection={selection} label="Pilih semua paket soal" />
                  <Th>Judul</Th>
                  <Th className="text-right">Soal</Th>
                  <Th className="text-right">Total bobot</Th>
                  <Th className="text-right">Dipakai</Th>
                  <Th>Diperbarui</Th>
                  <Th>
                    <span className="sr-only">Aksi</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {pager.items.map((questionSet) => (
                  <Tr key={questionSet.id} selected={selection.isSelected(questionSet.id)}>
                    <SelectCell selection={selection} item={questionSet} label={`Pilih ${questionSet.title}`} />
                    <Td className="max-w-80">
                      <Link
                        to={detailPath(questionSet.id)}
                        className="line-clamp-1 type-label text-fg hover:text-primary-700 hover:underline"
                      >
                        {questionSet.title}
                      </Link>
                      {questionSet.description && (
                        <p className="line-clamp-1 type-caption text-fg-muted">{questionSet.description}</p>
                      )}
                    </Td>
                    <Td className="text-right tabular-nums">{questionSet.question_count}</Td>
                    <Td className="text-right tabular-nums">{formatPoints(questionSet.total_points)}</Td>
                    <Td className="text-right tabular-nums">{questionSet.exam_count} ujian</Td>
                    <Td className="text-fg-muted tabular-nums">{formatDateTime(questionSet.updated_at)}</Td>
                    <Td>
                      <RowActions
                        name={questionSet.title}
                        actions={[
                          {
                            label: "Hapus paket",
                            icon: Trash2,
                            danger: true,
                            onSelect: () => setDeleting(questionSet),
                          },
                        ]}
                      />
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination {...pager.props} />
          </>
        )}
      </Panel>
      {deleting && (
        <ConfirmDialog
          open
          title="Hapus paket soal?"
          description={deleting.title}
          consequences={CONSEQUENCES}
          confirmLabel="Hapus paket"
          onConfirm={async () => {
            await questionSetsApi.remove(deleting.id)
            toast("Paket soal dihapus.")
            selection.clear()
            reload()
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      <BulkDeleteDialog
        items={bulk}
        noun="paket soal"
        nameOf={(questionSet) => questionSet.title}
        consequences={CONSEQUENCES}
        run={(items, progress) =>
          deleteEach(
            items,
            (questionSet) => questionSet.title,
            (questionSet) => questionSetsApi.remove(questionSet.id),
            progress,
          )
        }
        onClose={() => setBulk(null)}
        onDone={(outcome) => {
          if (outcome.deleted > 0) toast(`${outcome.deleted} paket soal dihapus.`)
          selection.clear()
          reload()
        }}
      />
      <QuestionSetFormModal
        open={formOpen}
        courseId={course.id}
        questionSet={null}
        onClose={() => setFormOpen(false)}
        onSaved={created}
      />
    </Page>
  )
}
