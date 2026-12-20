import { useEffect, useState } from "react"
import { Link } from "react-router"
import { AlertTriangle, BadgeCheck, RefreshCw, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import Badge from "@/shared/Badge"
import ConfirmDialog from "@/shared/ConfirmDialog"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { useToast } from "@/shared/Toast"
import { examsApi } from "@/features/exams/api"
import {
  ATTEMPT_STATE_LABELS,
  examStatus,
  formatGrade,
  gradeRecap,
  toGrade,
  type Exam,
  type ExamParticipant,
} from "@/features/exams/exams"

const STATE_TONES = { not_started: "neutral", in_progress: "primary", submitted: "success" } as const
const POLL_MS = 15_000

function Grade({ participant, total }: { participant: ExamParticipant; total: string }) {
  if (participant.state !== "submitted" || participant.score === null) return <span className="text-neutral-400">–</span>
  const grade = formatGrade(toGrade(participant.score, total))
  if (participant.pending_review === 0) return <span className="tabular-nums">{grade}</span>
  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-neutral-400 tabular-nums">{grade}</span>
      <Badge tone="warning">{participant.pending_review} perlu ditinjau</Badge>
    </span>
  )
}

export default function ExamParticipants({ exam, onExamChange }: { exam: Exam; onExamChange: (exam: Exam) => void }) {
  const toast = useToast()
  const now = useNow()
  const classKey = exam.classes.map((cls) => cls.id).join(",")
  const { data, error, loading, reload } = useAsync(() => examsApi.participants(exam.id), [exam.id, classKey])
  const [publishing, setPublishing] = useState(false)
  const status = examStatus(exam, now)
  const published = exam.status === "published"
  const recap = gradeRecap(data ?? [], exam.total_points)

  useEffect(() => {
    if (!published || status !== "ongoing") return
    const timer = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(timer)
  }, [published, status, reload])

  const publishResults = async () => {
    onExamChange(await examsApi.publishResults(exam.id))
    toast("Nilai diterbitkan.")
  }

  const hasEssay = exam.questions.some((question) => question.question_type === "essay")
  const canPublishResults = published && hasEssay && status === "finished" && !exam.results_published_at

  return (
    <Panel>
      <PanelToolbar>
        <div className="min-w-0 flex-1">
          <p className="type-title-md text-neutral-900">Peserta dan nilai</p>
          <p className="type-body-sm text-neutral-500">
            {data
              ? `${data.length} mahasiswa · ${recap.submitted} dikumpulkan · ${recap.inProgress} mengerjakan` +
                (recap.average !== null
                  ? ` · rata-rata ${formatGrade(recap.average)} · terendah ${formatGrade(recap.lowest ?? 0)} · tertinggi ${formatGrade(recap.highest ?? 0)}`
                  : "")
              : "Mahasiswa di kelas peserta"}
          </p>
        </div>
        {exam.results_published_at ? (
          <Badge tone="success">Nilai terbit</Badge>
        ) : published && !hasEssay ? (
          <Badge tone="success">Nilai langsung terbit</Badge>
        ) : (
          canPublishResults && (
            <Button onClick={() => setPublishing(true)} disabled={!data || recap.pending > 0}>
              <BadgeCheck aria-hidden="true" />
              Terbitkan nilai
            </Button>
          )
        )}
        <Button variant="outline" size="icon" onClick={reload} aria-label="Muat ulang peserta" title="Muat ulang">
          <RefreshCw aria-hidden="true" />
        </Button>
      </PanelToolbar>
      {published && hasEssay && !exam.results_published_at && (
        <p className="border-b border-neutral-100 px-4 py-2.5 type-body-sm text-neutral-500">
          {status === "finished"
            ? recap.pending > 0
              ? `Tinjau ${recap.pending} jawaban esai sebelum menerbitkan nilai.`
              : "Nilai dapat diterbitkan. Mahasiswa melihat nilai, kunci, dan umpan balik setelah diterbitkan."
            : "Nilai dapat diterbitkan setelah jadwal ujian berakhir."}
        </p>
      )}
      {loading && !data ? (
        <LoadingRows rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.length ? (
        <EmptyState
          icon={Users}
          title={exam.classes.length ? "Kelas peserta belum memiliki mahasiswa" : "Belum ada kelas peserta"}
          description={
            exam.classes.length ? "Mahasiswa ditambahkan ke kelas oleh admin." : "Pilih kelas peserta melalui Ubah informasi."
          }
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>NRP</Th>
              <Th>Nama</Th>
              <Th>Kelas</Th>
              <Th>Pengerjaan</Th>
              <Th className="text-right">Keluar layar</Th>
              <Th>Nilai</Th>
              <Th className="w-24">
                <span className="sr-only">Aksi</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {data.map((student) => (
              <Tr key={`${student.class_id}:${student.id}`}>
                <Td className="tabular-nums">{student.nrp ?? "-"}</Td>
                <Td className="font-medium text-neutral-900">{student.name}</Td>
                <Td>{student.class_name}</Td>
                <Td>
                  <Badge tone={STATE_TONES[student.state]}>{ATTEMPT_STATE_LABELS[student.state]}</Badge>
                </Td>
                <Td className="text-right tabular-nums">
                  {student.violation_count > 0 ? (
                    <span className="inline-flex items-center gap-1 text-warning-700">
                      <AlertTriangle className="size-4" aria-hidden="true" />
                      {student.violation_count}
                    </span>
                  ) : (
                    <span className="text-neutral-400">0</span>
                  )}
                </Td>
                <Td>
                  <Grade participant={student} total={exam.total_points} />
                </Td>
                <Td>
                  {student.attempt_id && (
                    <Link
                      to={`/courses/${exam.course.id}/exams/${exam.id}/attempts/${student.attempt_id}`}
                      className="type-label-lg text-primary-700 hover:underline"
                    >
                      Tinjau
                    </Link>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <ConfirmDialog
        open={publishing}
        title="Terbitkan nilai"
        tone="primary"
        description="Mahasiswa yang mengerjakan dapat melihat nilai akhir, skor per soal, kunci jawaban, dan umpan balik. Nilai yang diubah setelah terbit langsung terlihat oleh mahasiswa."
        confirmLabel="Terbitkan"
        onConfirm={publishResults}
        onClose={() => setPublishing(false)}
      />
    </Panel>
  )
}
