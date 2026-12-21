import { useState, type ReactNode } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { Check, CheckCheck, FileSearch, ListX, Loader2, Pencil, Trash2, TriangleAlert, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getApiErrorMessage } from "@/lib/api"
import { useAsync } from "@/lib/useAsync"
import Alert from "@/shared/Alert"
import BackLink from "@/shared/BackLink"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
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

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="type-label-md text-neutral-500">{label}</dt>
      <dd className="type-body-md mt-1 break-words text-neutral-900">{children}</dd>
    </div>
  )
}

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
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 px-5 py-3">
        <h2 className="type-label-lg text-neutral-900">Soal {candidate.position}</h2>
        <Badge tone={REVIEW_STATUS_TONES[candidate.review_status]}>
          {REVIEW_STATUS_LABELS[candidate.review_status]}
        </Badge>
        {candidate.is_edited && <Badge tone="primary">Diedit</Badge>}
        {candidate.topic && <span className="type-body-sm text-neutral-500">Topik: {candidate.topic.name}</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          {pending ? (
            <>
              <Button variant="outline" size="sm" onClick={onEdit} disabled={busy}>
                <Pencil aria-hidden="true" />
                Ubah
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
                className="type-label-md text-primary-700 hover:underline"
              >
                Lihat di bank soal
              </Link>
            )
          )}
        </div>
      </div>
      <div className="space-y-4 p-5">
        <p className="type-body-lg whitespace-pre-line text-neutral-900"><MathText text={candidate.question_text} /></p>
        <Answer question={{ ...candidate, question_type: generation.question_type }} />
        {candidate.explanation && <Section title="Pembahasan"><MathText text={candidate.explanation} /></Section>}
        {pending && candidate.warnings.length > 0 && (
          <Alert variant="warning">
            <p className="type-label-md">Periksa sebelum menerima:</p>
            <ul className="mt-1 list-disc pl-4">
              {candidate.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </Alert>
        )}
        {(candidate.source_quote || source) && (
          <details className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
            <summary className="type-label-md flex cursor-pointer items-center gap-2 text-neutral-700">
              <FileSearch className="size-4" aria-hidden="true" />
              Sumber di materi
              {source?.material && (
                <span className="type-body-sm text-neutral-500">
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
                <Section title="Isi chunk sumber">{source.content}</Section>
              ) : (
                <p className="type-body-sm text-neutral-500">Chunk sumber sudah dihapus bersama materinya.</p>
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
      <div className="space-y-5 p-6">
        <BackLink to={listPath}>Generasi Soal</BackLink>
        <Panel>
          <LoadingRows rows={4} />
        </Panel>
      </div>
    )
  }
  if (error && !data) {
    return (
      <div className="space-y-5 p-6">
        <BackLink to={listPath}>Generasi Soal</BackLink>
        <Panel>
          <ErrorState error={error} onRetry={reload} />
        </Panel>
      </div>
    )
  }
  if (!data) return null

  const pending = data.candidates.filter((candidate) => candidate.review_status === "pending")
  const flagged = pending.filter((candidate) => candidate.warnings.length > 0).length
  const running = isRunning(data.status)

  return (
    <div className="space-y-5 p-6">
      <BackLink to={listPath}>Generasi Soal</BackLink>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="type-headline-md text-neutral-900">Hasil generasi</h1>
            <GenerationStatusBadge generation={data} />
          </div>
          <p className="type-body-md mt-1 text-neutral-500">
            {materialName(data)} · {topicNames(data)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setDeleting(true)}
            disabled={running || busyId !== null}
            title={running ? "Tunggu hingga generasi selesai" : undefined}
          >
            <Trash2 aria-hidden="true" />
            Hapus riwayat
          </Button>
          {pending.length > 0 && (
            <>
              <Button
                variant="outline"
                onClick={() => setRejectingAll(true)}
                disabled={busyId !== null}
                className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
              >
                <ListX aria-hidden="true" />
                Tolak semua ({pending.length})
              </Button>
              <Button onClick={() => setAcceptingAll(true)} disabled={busyId !== null}>
                <CheckCheck aria-hidden="true" />
                Terima semua ({pending.length})
              </Button>
            </>
          )}
        </div>
      </div>
      <Panel className="p-5">
        <dl className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Info label="Tipe soal">
            <Badge tone={QUESTION_TYPE_TONES[data.question_type]}>{QUESTION_TYPE_LABELS[data.question_type]}</Badge>
          </Info>
          <Info label="Kesulitan">{DIFFICULTY_LABELS[data.difficulty]}</Info>
          <Info label="Level Bloom">{data.bloom_level ? BLOOM_LABELS[data.bloom_level] : "Mengikuti kesulitan"}</Info>
          <Info label="Jumlah">
            {data.candidate_count} dari {data.question_count} diminta
          </Info>
          <Info label="Materi">{materialName(data)}</Info>
          <Info label="Topik">{topicNames(data)}</Info>
          <Info label="Dibuat">{formatDateTime(data.created_at)}</Info>
        </dl>
      </Panel>
      {running && (
        <Alert variant="info">
          AI sedang membuat soal. Soal yang sudah jadi muncul di bawah dan halaman diperbarui otomatis.
        </Alert>
      )}
      {data.error_message && (
        <Alert variant={data.status === "failed" ? "error" : "warning"}>{data.error_message}</Alert>
      )}
      {data.candidates.length === 0
        ? !running && (
            <Panel>
              <EmptyState
                icon={TriangleAlert}
                title="Tidak ada soal"
                description="Generasi ini tidak menghasilkan soal. Buat generasi baru dari halaman Generasi Soal."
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
        title={`Terima ${pending.length} soal`}
        description={
          <>
            Semua soal yang belum direview akan masuk ke bank soal.
            {flagged > 0 && ` ${flagged} di antaranya memiliki peringatan yang sebaiknya diperiksa dahulu.`} Soal yang
            sudah diterima tetap dapat diubah atau dihapus di bank soal.
          </>
        }
        confirmLabel="Terima semua"
        tone="primary"
        onConfirm={acceptAll}
        onClose={() => setAcceptingAll(false)}
      />
      <ConfirmDialog
        open={rejectingAll}
        title={`Tolak ${pending.length} soal`}
        description="Semua soal yang belum direview akan ditolak dan tidak masuk ke bank soal. Soal yang sudah diterima tidak berubah. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Tolak semua"
        onConfirm={rejectAll}
        onClose={() => setRejectingAll(false)}
      />
      <ConfirmDialog
        open={deleting}
        title="Hapus riwayat generasi"
        description="Riwayat generasi ini beserta soal yang belum diterima atau ditolak akan dihapus permanen. Soal yang sudah diterima tetap ada di bank soal. Data ini juga tidak lagi ikut dalam ekspor evaluasi. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Hapus"
        onConfirm={remove}
        onClose={() => setDeleting(false)}
      />
      <ScrollTopButton />
    </div>
  )
}
