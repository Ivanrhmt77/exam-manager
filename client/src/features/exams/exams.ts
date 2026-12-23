import { TERM_ORDER, type ClassItem, type Term } from "@/shared/academic"
import type { Difficulty, Keyword, QuestionType } from "@/features/questions/questions"

export type ExamType = "uts" | "uas" | "quiz" | "other"
export type ExamNature = "open" | "closed"

export type ExamClass = { id: string; name: string }
export type PublishStatus = "draft" | "published"
export type AttemptState = "not_started" | "in_progress" | "submitted"
export type AnswerStatus = "ungraded" | "auto_graded" | "needs_review" | "failed" | "reviewed"
export type GradingMethod = "key" | "exact" | "alternative" | "approximate" | "ai" | "manual"

export type ExamSummary = {
  id: string
  question_set: { id: string; title: string } | null
  title: string
  exam_type: ExamType
  academic_year: number
  term: Term
  nature: ExamNature
  starts_at: string | null
  ends_at: string | null
  duration_minutes: number
  question_count: number
  total_points: string
  classes: ExamClass[]
  status: PublishStatus
  show_answer_key: boolean
  attempt_count: number
  created_at: string
  updated_at: string
}

export type ExamQuestion = {
  id: string
  question_id: string | null
  position: number
  points: string
  question_type: QuestionType
  difficulty: Difficulty
  topic_name: string | null
  question_text: string
  options: { content: string; is_correct: boolean }[]
  answer_key: string | null
  accepted_answers: string[]
  keywords: Keyword[]
  rubric: string | null
  explanation: string | null
}

export type ExamCourse = { id: string; code: string; name: string }

export type UpcomingExam = ExamSummary & { course: ExamCourse }

export type Exam = ExamSummary & {
  course: ExamCourse
  lecturer_name: string
  instructions: string | null
  questions: ExamQuestion[]
}

export type ExamInput = {
  title: string
  exam_type: ExamType
  academic_year: number
  term: Term
  nature: ExamNature
  starts_at: string | null
  ends_at: string | null
  duration_minutes: number
  instructions: string | null
  show_answer_key: boolean
  class_ids: string[]
}

export type ExamParticipant = {
  id: string
  name: string
  nrp: string | null
  class_id: string
  class_name: string
  attempt_id: string | null
  state: AttemptState
  started_at: string | null
  submitted_at: string | null
  violation_count: number
  score: string | null
  pending_review: number
}

export type AnsweredQuestion = {
  id: string
  question: ExamQuestion
  selected_position: number | null
  answer_text: string | null
  status: AnswerStatus
  method: GradingMethod | null
  score: string | null
  feedback: string | null
  ai: AiGrading | null
}

export type AiGrading = {
  suggested_score: string | null
  llm_score: number | null
  keyword_score: string | null
  matched_keywords: string[]
  reason: string | null
  error_message: string | null
}

export type AttemptReview = {
  id: string
  exam_id: string
  student: { id: string; name: string; nrp: string | null }
  started_at: string
  deadline_at: string
  submitted_at: string | null
  violation_count: number
  score: string | null
  total_points: string
  answers: AnsweredQuestion[]
}

export const ATTEMPT_STATE_LABELS: Record<AttemptState, string> = {
  not_started: "Belum mulai",
  in_progress: "Mengerjakan",
  submitted: "Dikumpulkan",
}

export const ANSWER_STATUS_LABELS: Record<AnswerStatus, string> = {
  ungraded: "Belum dinilai",
  auto_graded: "Otomatis",
  needs_review: "Perlu di-review",
  failed: "AI gagal",
  reviewed: "Dinilai dosen",
}

export function aiPending(answer: AnsweredQuestion) {
  return answer.status === "needs_review" && answer.ai !== null && answer.ai.llm_score === null
}

export function typoCount(answer: AnsweredQuestion) {
  if (answer.method !== "approximate" || answer.score === null) return 0
  return Math.round(4 * (1 - Number(answer.score) / Number(answer.question.points)))
}

export function toGrade(score: string | number, total: string | number) {
  const max = Number(total)
  return max > 0 ? Math.round((Number(score) / max) * 10000) / 100 : 0
}

export function formatGrade(value: number) {
  return value.toLocaleString("id-ID", { maximumFractionDigits: 1 })
}

export function gradeRecap(participants: ExamParticipant[], total: string) {
  const grades = participants
    .filter((p) => p.state === "submitted" && p.score !== null && p.pending_review === 0)
    .map((p) => toGrade(p.score as string, total))
  return {
    submitted: participants.filter((p) => p.state === "submitted").length,
    inProgress: participants.filter((p) => p.state === "in_progress").length,
    pending: participants.reduce((sum, p) => sum + p.pending_review, 0),
    average: grades.length ? grades.reduce((sum, value) => sum + value, 0) / grades.length : null,
    lowest: grades.length ? Math.min(...grades) : null,
    highest: grades.length ? Math.max(...grades) : null,
  }
}

function csvCell(value: string | number) {
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function recapCsv(participants: ExamParticipant[], total: string) {
  const header = ["NRP", "Nama", "Kelas", "Pengerjaan", "Keluar layar", "Skor", "Nilai", "Perlu di-review"]
  const rows = participants.map((p) => {
    const graded = p.state === "submitted" && p.score !== null
    return [
      p.nrp ?? "",
      p.name,
      p.class_name,
      ATTEMPT_STATE_LABELS[p.state],
      p.violation_count,
      graded ? Number(p.score) : "",
      graded && p.pending_review === 0 ? toGrade(p.score as string, total) : "",
      p.pending_review,
    ]
  })
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n")
}

export function recapFilename(exam: Exam) {
  return `Rekap nilai - ${exam.title}`.replace(/[\\/:*?"<>|]+/g, " ").trim() + ".csv"
}

export type DocumentVersion = "questions" | "key"
export type DocumentFormat = "pdf" | "docx"

export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  uts: "UTS",
  uas: "UAS",
  quiz: "Kuis",
  other: "Lainnya",
}

export const NATURE_LABELS: Record<ExamNature, string> = {
  closed: "Tertutup",
  open: "Terbuka",
}

export const WIB_OFFSET = "+07:00"

export function wibParts(iso: string | null) {
  if (!iso) return { date: "", time: "" }
  const shifted = new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000).toISOString()
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) }
}

export function wibTime(value: string | null) {
  if (!value) return "-"
  const { date, time } = wibParts(value)
  return `${date.split("-").reverse().join("/")} ${time.replace(":", ".")} WIB`
}

export function wibIso(date: string, time: string) {
  return `${date}T${time}:00${WIB_OFFSET}`
}

const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"]

export function formatSchedule(exam: Pick<ExamSummary, "starts_at" | "ends_at">) {
  if (!exam.starts_at || !exam.ends_at) return "Belum dijadwalkan"
  const start = wibParts(exam.starts_at)
  const end = wibParts(exam.ends_at)
  const [year, month, day] = start.date.split("-").map(Number)
  const date = new Date(year, month - 1, day)
  const label = `${DAY_NAMES[date.getDay()]}, ${date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}`
  const endLabel = end.date === start.date ? end.time : `${end.date} ${end.time}`
  return `${label} · ${start.time.replace(":", ".")}–${endLabel.replace(":", ".")} WIB`
}

export type ExamStatus = "draft" | "scheduled" | "ongoing" | "finished"

export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  draft: "Draf",
  scheduled: "Terjadwal",
  ongoing: "Berlangsung",
  finished: "Selesai",
}

export function examStatus(exam: Pick<ExamSummary, "status" | "starts_at" | "ends_at">, now: Date): ExamStatus {
  if (exam.status !== "published" || !exam.starts_at || !exam.ends_at) return "draft"
  if (now < new Date(exam.starts_at)) return "scheduled"
  return now < new Date(exam.ends_at) ? "ongoing" : "finished"
}

export type ExamFormValues = {
  title: string
  exam_type: ExamType
  period: string
  nature: ExamNature
  date: string
  start_time: string
  end_time: string
  duration_minutes: string
  instructions: string
  show_answer_key: boolean
  class_ids: string[]
}

export type ExamFormErrors = Partial<Record<keyof ExamFormValues, string>>

export function periodKey(year: number, term: Term) {
  return `${year}:${term}`
}

export function formFromExam(exam: Exam): ExamFormValues {
  const start = wibParts(exam.starts_at)
  const end = wibParts(exam.ends_at)
  return {
    title: exam.title,
    exam_type: exam.exam_type,
    period: periodKey(exam.academic_year, exam.term),
    nature: exam.nature,
    date: start.date,
    start_time: start.time,
    end_time: end.time,
    duration_minutes: String(exam.duration_minutes),
    instructions: exam.instructions ?? "",
    show_answer_key: exam.show_answer_key,
    class_ids: exam.classes.map((cls) => cls.id),
  }
}

export type ClassGroup = { key: string; academic_year: number; term: Term; classes: ClassItem[] }

export function examClassGroups(classes: ClassItem[], courseId: string, assigned: string[]): ClassGroup[] {
  const groups = new Map<string, ClassGroup>()
  for (const cls of classes) {
    if (cls.course.id !== courseId || (cls.status !== "active" && !assigned.includes(cls.id))) continue
    const key = periodKey(cls.academic_year, cls.term)
    const group = groups.get(key) ?? { key, academic_year: cls.academic_year, term: cls.term, classes: [] }
    group.classes.push(cls)
    groups.set(key, group)
  }
  return [...groups.values()].sort(
    (a, b) => a.academic_year - b.academic_year || TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term),
  )
}

function minutes(time: string) {
  const [hours, mins] = time.split(":").map(Number)
  return hours * 60 + mins
}

export function validateExamForm(values: ExamFormValues): ExamFormErrors {
  const errors: ExamFormErrors = {}
  if (!values.title.trim()) errors.title = "Judul wajib diisi."
  if (!values.class_ids.length) errors.class_ids = "Pilih minimal satu kelas peserta."
  const duration = Number(values.duration_minutes)
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) errors.duration_minutes = "Durasi 1–600 menit."
  const scheduled = [values.date, values.start_time, values.end_time]
  if (scheduled.some(Boolean)) {
    if (!values.date) errors.date = "Isi tanggal ujian."
    if (!values.start_time) errors.start_time = "Isi jam mulai."
    if (!values.end_time) errors.end_time = "Isi jam selesai."
    if (values.start_time && values.end_time) {
      const window = minutes(values.end_time) - minutes(values.start_time)
      if (window <= 0) errors.end_time = "Jam selesai harus setelah jam mulai."
      else if (!errors.duration_minutes && duration > window)
        errors.duration_minutes = "Durasi melebihi rentang jam ujian."
    }
  }
  return errors
}

export function formToInput(values: ExamFormValues): ExamInput {
  const [year, term] = values.period.split(":")
  const scheduled = Boolean(values.date && values.start_time && values.end_time)
  return {
    title: values.title.trim(),
    exam_type: values.exam_type,
    academic_year: Number(year),
    term: term as Term,
    nature: values.nature,
    starts_at: scheduled ? wibIso(values.date, values.start_time) : null,
    ends_at: scheduled ? wibIso(values.date, values.end_time) : null,
    duration_minutes: Number(values.duration_minutes),
    instructions: values.instructions.trim() || null,
    show_answer_key: values.show_answer_key,
    class_ids: values.class_ids,
  }
}

const SHORT_NAMES: Partial<Record<ExamType, string>> = { uts: "UTS", uas: "UAS", quiz: "Kuis" }

export function documentFilename(exam: Exam, version: DocumentVersion, format: DocumentFormat) {
  const name = SHORT_NAMES[exam.exam_type] ?? exam.title
  const stem = `${name} - ${exam.course.name}${version === "key" ? " - Kunci Jawaban" : ""}`
  return `${stem.replace(/[\\/:*?"<>|]+/g, " ").trim()}.${format}`
}

export function scoreError(value: string, points: string) {
  const score = Number(value.replace(",", "."))
  if (value.trim() === "" || Number.isNaN(score)) return "Isi nilai."
  if (score < 0 || score > Number(points)) return `Nilai 0–${Number(points).toLocaleString("id-ID")}.`
  if (Math.round(score * 100) !== score * 100) return "Maksimal dua angka desimal."
  return undefined
}
