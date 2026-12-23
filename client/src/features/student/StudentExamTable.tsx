import { Link } from "react-router"
import Badge from "@/shared/Badge"
import { Table, Td, Th, Tr } from "@/shared/Table"
import { EXAM_TYPE_LABELS, formatGrade, formatSchedule, toGrade } from "@/features/exams/exams"
import {
  ACTION_LABELS,
  PHASE_LABELS,
  examPhase,
  studentAction,
  type ExamPhase,
  type StudentAction,
  type StudentExam,
} from "@/features/student/studentExams"
import Pagination, { usePaged } from "@/shared/Pagination"

const PHASE_TONES = { open: "success", upcoming: "primary", closed: "neutral" } as const
const ACTION_TONES = {
  start: "warning",
  resume: "primary",
  result: "success",
  waiting: "neutral",
  missed: "danger",
  upcoming: "neutral",
} as const

export function PhaseBadge({ phase }: { phase: ExamPhase }) {
  return (
    <Badge tone={PHASE_TONES[phase]}>
      {phase === "open" && (
        <span className="mr-1.5 size-1.5 animate-pulse rounded-full bg-success-500" aria-hidden="true" />
      )}
      {PHASE_LABELS[phase]}
    </Badge>
  )
}

export function AnswerKeyBadge({ shown, available }: { shown: boolean; available: boolean }) {
  if (!shown) return <Badge tone="neutral">Tidak dibagikan</Badge>
  return available ? <Badge tone="success">Sudah keluar</Badge> : <Badge tone="warning">Belum keluar</Badge>
}

export function ActionBadge({ exam, action }: { exam: StudentExam; action: StudentAction }) {
  if (action === "result" && exam.attempt.score !== null)
    return <Badge tone="success">Nilai {formatGrade(toGrade(exam.attempt.score, exam.total_points))}</Badge>
  return <Badge tone={ACTION_TONES[action]}>{ACTION_LABELS[action]}</Badge>
}

export default function StudentExamTable({
  exams,
  now,
  showCourse = true,
}: {
  exams: StudentExam[]
  now: Date
  showCourse?: boolean
}) {
  const pager = usePaged(exams)
  return (
    <>
      <Table>
        <thead>
          <tr>
            <Th>Ujian</Th>
            <Th>Jadwal</Th>
            <Th>Durasi</Th>
            <Th>Status</Th>
            <Th>Pengerjaan</Th>
          </tr>
        </thead>
        <tbody>
          {pager.items.map((exam) => (
            <Tr key={exam.id}>
              <Td className="max-w-80">
                <Link
                  to={`/student/exams/${exam.id}`}
                  className="line-clamp-2 type-label text-fg hover:text-primary-700 hover:underline"
                >
                  {exam.title}
                </Link>
                <span className="block type-caption text-fg-muted">
                  {EXAM_TYPE_LABELS[exam.exam_type]}
                  {showCourse ? ` · ${exam.course.code} ${exam.course.name}` : ""}
                </span>
              </Td>
              <Td className="tabular-nums">{formatSchedule(exam)}</Td>
              <Td className="tabular-nums">{exam.duration_minutes} menit</Td>
              <Td>
                <PhaseBadge phase={examPhase(exam, now)} />
              </Td>
              <Td>
                <ActionBadge exam={exam} action={studentAction(exam, now)} />
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      <Pagination {...pager.props} />
    </>
  )
}
