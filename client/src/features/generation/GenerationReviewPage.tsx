import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { Check, CheckCheck, FileSearch, ListX, Loader2, Pencil, Trash2, TriangleAlert, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { DetailList, Page } from "@/shared/Layout"
import PageHeader from "@/shared/PageHeader"
import { ActionMenu } from "@/shared/RowActions"
import ScrollTopButton from "@/shared/ScrollTopButton"
import { Panel } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { useCourse } from "@/features/lecturer/CourseLayout"
import { generationApi } from "@/features/generation/api"
import CandidateFormModal from "@/features/generation/CandidateFormModal"
import GenerationStatusBadge from "@/features/generation/GenerationStatusBadge"
import {
  REVIEW_STATUS_LABELS,
  REVIEW_STATUS_TONES,
  isRunning,
  materialName,
  topicNames,
  type Candidate,
  type GenerationDetail,
} from "@/features/generation/generation"
import { formatDateTime, usePolling } from "@/features/materials/materials"
import { Answer, Section } from "@/features/questions/QuestionMeta"
import {
  BLOOM_LABELS,
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_TONES,
} from "@/features/questions/questions"
import MathText from "@/shared/MathText"

type CandidateCardProps = {
  candidate: Candidate
  generation: GenerationDetail
  courseId: string
  busy: boolean
  onEdit: () => void
  onAccept: () => void
  onReject: () => void
}

function CandidateCard({ candidate, generation, courseId, busy, onEdit, onAccept, onReject }: CandidateCardProps) {
  const pending = candidate.review_status === "pending"
  const source = candidate.source_chunk
  return (
    <Panel className={candidate.review_status === "rejected" ? "opacity-70" : undefined}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
        <h2 className="type-item-title text-fg">Soal {candidate.position}</h2>
        <Badge tone={REVIEW_STATUS_TONES[candidate.review_status]}>
          {REVIEW_STATUS_LABELS[candidate.review_status]}
        </Badge>
        {candidate.is_edited && <Badge tone="primary">Diedit</Badge>}
        {candidate.topic && <span className="type-caption text-fg-muted">Topik: {candidate.topic.name}</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          {pending ? (
            <>
              <Button variant="outline" size="sm" onClick={onEdit} disabled={busy}>
                <Pencil aria-hidden="true" />
                Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onReject}
                disabled={busy}
                className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
              >
                <X aria-hidden="true" />
                Tolak
              </Button>
              <Button size="sm" onClick={onAccept} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
                Terima
              </Button>
            </>
          ) : (
            candidate.question_id && (
              <Link
                to={`/courses/${courseId}/bank/${candidate.question_id}`}
                className="type-label-sm text-primary-700 hover:underline"
              >
                Lihat di bank soal
              </Link>
            )
          )}
        </div>
      </div>
      <div className="space-y-4 p-5">
        <p className="type-body-lg whitespace-pre-line text-fg">
          <MathText text={candidate.question_text} />
        </p>
        <Answer question={{ ...candidate, question_type: generation.question_type }} />
        {candidate.explanation && (
          <Section title="Pembahasan">
            <MathText text={candidate.explanation} />
          </Section>
        )}
        {pending && candidate.warnings.length > 0 && (
          <Alert variant="warning">
            <p className="type-label">Periksa sebelum menerima:</p>
            <ul className="mt-1 list-disc pl-4">
              {candidate.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </Alert>
        )}
        {(candidate.source_quote || source) && (
          <details className="rounded-lg border border-line bg-surface-muted px-4 py-3">
            <summary className="flex cursor-pointer items-center gap-2 type-label text-fg-secondary">
              <FileSearch className="size-4" aria-hidden="true" />
              Sumber di materi
              {source?.material && (
                <span className="type-caption text-fg-muted">
                  · {source.material.name}
                  {source.page_number ? `, halaman ${source.page_number}` : ""}
                </span>
              )}
            </summary>
            <div className="mt-3 space-y-3">
              {candidate.source_quote && (
                <Section title="Kutipan pendukung kunci">
                  <q className="italic">{candidate.source_quote}</q>
                </Section>
              )}
              {source ? (
                <Section title="Isi potongan teks sumber">{source.content}</Section>
              ) : (
                <p className="type-caption text-fg-muted">Potongan teks sumber sudah terhapus bersama materinya.</p>
              )}
            </div>
          </details>
        )}
      </div>
    </Panel>
  )
}

export default function GenerationReviewPage() {
  const course = useCourse()
  const { generationId = "" } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(() => generationApi.get(generationId), [generationId])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Candidate | null>(null)
  const [acceptingAll, setAcceptingAll] = useState(false)
  const [rejectingAll, setRejectingAll] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const listPath = `/courses/${course.id}/generations`
  const crumbs = [{ label: "Generasi Soal", to: listPath }]

  usePolling(Boolean(data && isRunning(data.status)), reload)

  const act = async (candidate: Candidate, action: "accept" | "reject") => {
    setBusyId(candidate.id)
    try {
      await generationApi[action](candidate.id)
      toast(
        action === "accept" ? `Soal ${candidate.position} masuk ke bank soal.` : `Soal ${candidate.position} ditolak.`,
      )
      reload()
    } catch (err) {
      toast(getApiErrorMessage(err), "error")
    } finally {
      setBusyId(null)
    }
  }

  const acceptAll = async () => {
    const result = await generationApi.acceptAll(generationId)
    toast(`${result.accepted} soal masuk ke bank soal.`)
    reload()
  }

  const rejectAll = async () => {
    const result = await generationApi.rejectAll(generationId)
    toast(`${result.rejected} soal ditolak.`)
    reload()
  }

  const remove = async () => {
    await generationApi.remove(generationId)
    toast("Riwayat generasi dihapus.")
    navigate(listPath)
  }

  if (loading && !data) {
    return (
      <Page>
        <PageHeader breadcrumbs={crumbs} title="Hasil generasi" />
        <Panel>
          <LoadingRows rows={4} />
        </Panel>
      </Page>
    )
  }
  if (error && !data) {
    return (
      <Page>
        <PageHeader breadcrumbs={crumbs} title="Hasil generasi" />
        <Panel>
          <ErrorState error={error} onRetry={reload} />
        </Panel>
      </Page>
    )
  }
  if (!data) return null

  const pending = data.candidates.filter((candidate) => candidate.review_status === "pending")
  const flagged = pending.filter((candidate) => candidate.warnings.length > 0).length
  const running = isRunning(data.status)

  return (
    <Page>
      <PageHeader
        breadcrumbs={crumbs}
        title="Hasil generasi"
        meta={
          <>
            <GenerationStatusBadge generation={data} />
            {pending.length > 0 && <Badge tone="warning">{pending.length} perlu di-review</Badge>}
          </>
        }
        description={`${materialName(data)} · ${topicNames(data)}`}
        actions={
          <>
            {pending.length > 0 && (
              <>
                <Button variant="outline" onClick={() => setRejectingAll(true)} disabled={busyId !== null}>
                  <ListX aria-hidden="true" />
                  Tolak semua
                </Button>
                <Button onClick={() => setAcceptingAll(true)} disabled={busyId !== null}>
                  <CheckCheck aria-hidden="true" />
                  Terima semua ({pending.length})
                </Button>
              </>
            )}
            <ActionMenu
              label="Aksi lain untuk generasi ini"
              actions={[
                {
                  label: "Hapus riwayat",
                  icon: Trash2,
                  danger: true,
                  disabled: running || busyId !== null,
                  onSelect: () => setDeleting(true),
                },
              ]}
            />
          </>
        }
      />
      <Panel className="p-5">
        <DetailList
          columns={4}
          items={[
            {
              label: "Tipe soal",
              value: (
                <Badge tone={QUESTION_TYPE_TONES[data.question_type]}>{QUESTION_TYPE_LABELS[data.question_type]}</Badge>
              ),
            },
            { label: "Kesulitan", value: DIFFICULTY_LABELS[data.difficulty] },
            { label: "Level Bloom", value: data.bloom_level ? BLOOM_LABELS[data.bloom_level] : "Mengikuti kesulitan" },
            { label: "Jumlah", value: `${data.candidate_count} dari ${data.question_count} diminta` },
            { label: "Dibuat", value: formatDateTime(data.created_at) },
          ]}
        />
      </Panel>
      {running && <Alert variant="info">AI sedang membuat soal. Soal yang sudah jadi langsung tampil di bawah.</Alert>}
      {data.error_message && (
        <Alert variant={data.status === "failed" ? "error" : "warning"}>{data.error_message}</Alert>
      )}
      {data.candidates.length === 0
        ? !running && (
            <Panel>
              <EmptyState
                icon={TriangleAlert}
                title="Tidak ada soal"
                description="Coba buat generasi baru dari halaman Generasi Soal."
              />
            </Panel>
          )
        : data.candidates.map((candidate) => (
            <CandidateCard
              key={candidate.id}
              candidate={candidate}
              generation={data}
              courseId={course.id}
              busy={busyId === candidate.id}
              onEdit={() => setEditing(candidate)}
              onAccept={() => act(candidate, "accept")}
              onReject={() => act(candidate, "reject")}
            />
          ))}
      <CandidateFormModal
        candidate={editing}
        questionType={data.question_type}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          toast("Perubahan soal disimpan.")
          reload()
        }}
      />
      <ConfirmDialog
        open={acceptingAll}
        title={`Terima ${pending.length} soal?`}
        description={
          <>
            Semua soal yang belum di-review masuk ke bank soal.
            {flagged > 0 && ` ${flagged} di antaranya memiliki peringatan yang sebaiknya diperiksa terlebih dahulu.`}
          </>
        }
        confirmLabel="Terima semua"
        tone="primary"
        onConfirm={acceptAll}
        onClose={() => setAcceptingAll(false)}
      />
      <ConfirmDialog
        open={rejectingAll}
        title={`Tolak ${pending.length} soal?`}
        description="Semua soal yang belum di-review ditolak dan tidak masuk ke bank soal. Soal yang sudah diterima tidak berubah."
        consequences={["Soal yang ditolak tidak dapat diterima kembali."]}
        confirmLabel="Tolak semua"
        onConfirm={rejectAll}
        onClose={() => setRejectingAll(false)}
      />
      <ConfirmDialog
        open={deleting}
        title="Hapus riwayat generasi?"
        description={`${materialName(data)} · ${formatDateTime(data.created_at)}`}
        consequences={[
          "Soal yang belum diterima atau sudah ditolak ikut terhapus.",
          "Soal yang sudah diterima tetap ada di bank soal.",
        ]}
        confirmLabel="Hapus riwayat"
        onConfirm={remove}
        onClose={() => setDeleting(false)}
      />
      <ScrollTopButton />
    </Page>
  )
}
