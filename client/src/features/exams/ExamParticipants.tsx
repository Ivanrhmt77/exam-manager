import { useEffect } from "react"
import { Link } from "react-router"
import { AlertTriangle, Download, RefreshCw, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAsync } from "@/lib/useAsync"
import { useNow } from "@/lib/useNow"
import Badge from "@/shared/Badge"
import { EmptyState, ErrorState, LoadingRows } from "@/shared/DataState"
import { Panel, PanelToolbar, Table, Td, Th, Tr } from "@/shared/Table"
import { saveBlob } from "@/features/materials/materials"
import { examsApi } from "@/features/exams/api"
import {
  ATTEMPT_STATE_LABELS,
  examStatus,
  formatGrade,
  gradeRecap,
  recapCsv,
  recapFilename,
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

export default function ExamParticipants({ exam }: { exam: Exam }) {
  const now = useNow()
  const classKey = exam.classes.map((cls) => cls.id).join(",")
  const { data, error, loading, reload } = useAsync(() => examsApi.participants(exam.id), [exam.id, classKey])
  const status = examStatus(exam, now)
  const published = exam.status === "published"
  const recap = gradeRecap(data ?? [], exam.total_points)

  useEffect(() => {
    if (!published || status !== "ongoing") return
    const timer = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(timer)
  }, [published, status, reload])

  const hasEssay = exam.questions.some((question) => question.question_type === "essay")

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
        <Button
          variant="outline"
          onClick={() =>
            data &&
            saveBlob(
              new Blob(["\uFEFF" + recapCsv(data, exam.total_points)], { type: "text/csv;charset=utf-8" }),
              recapFilename(exam),
            )
          }
          disabled={!data?.length}
        >
          <Download aria-hidden="true" />
          Unduh rekap (CSV)
        </Button>
        <Button variant="outline" size="icon" onClick={reload} aria-label="Muat ulang peserta" title="Muat ulang">
          <RefreshCw aria-hidden="true" />
        </Button>
      </PanelToolbar>
      {published && (
        <p className="border-b border-neutral-100 px-4 py-2.5 type-body-sm text-neutral-500">
          {hasEssay
            ? recap.pending > 0
              ? `${recap.pending} jawaban esai perlu ditinjau. Esai dinilai AI terlebih dahulu sebagai usulan; nilai mahasiswa terbit otomatis setelah semua jawabannya ditinjau.`
              : "Nilai mahasiswa terbit otomatis setelah semua jawaban esainya ditinjau."
            : "Nilai mahasiswa terbit otomatis setelah jawaban dikumpulkan."}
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
    </Panel>
  )
}
