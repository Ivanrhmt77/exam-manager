import type { AnsweredQuestion, AttemptState, ExamCourse, ExamNature, ExamType } from "@/features/exams/exams"
import type { QuestionType } from "@/features/questions/questions"

export type StudentAttempt = {
  state: AttemptState
  started_at: string | null
  deadline_at: string | null
  submitted_at: string | null
  score: string | null
}

export type StudentExam = {
  id: string
  title: string
  exam_type: ExamType
  nature: ExamNature
  course: ExamCourse
  lecturer_name: string
  class_names: string[]
  starts_at: string
  ends_at: string
  duration_minutes: number
  question_count: number
  total_points: string
  results_published: boolean
  show_answer_key: boolean
  answer_key_available: boolean
  attempt: StudentAttempt
  instructions?: string | null
}

export type AttemptQuestion = {
  id: string
  position: number
  points: string
  question_type: QuestionType
  question_text: string
  options: string[]
  selected_position: number | null
  answer_text: string | null
}

export type Attempt = {
  id: string
  exam_id: string
  exam_title: string
  course_name: string
  nature: ExamNature
  deadline_at: string
  server_time: string
  violation_count: number
  questions: AttemptQuestion[]
}

export type AnswerInput = { selected_position: number | null; answer_text: string | null }

export type ExamResult = {
  exam_id: string
  title: string
  course: ExamCourse
  starts_at: string
  ends_at: string
  submitted_at: string
  score: string
  total_points: string
  show_answer_key: boolean
  answer_key_available: boolean
  answers: ResultAnswer[]
  answer_key: AnsweredQuestion[]
}

export type ResultAnswer = {
  id: string
  position: number
  points: string
  question_type: QuestionType
  question_text: string
  options: string[]
  selected_position: number | null
  answer_text: string | null
}

export type ExamPhase = "upcoming" | "open" | "closed"

export const PHASE_LABELS: Record<ExamPhase, string> = { upcoming: "Akan datang", open: "Berlangsung", closed: "Selesai" }

export function examPhase(exam: Pick<StudentExam, "starts_at" | "ends_at">, now: Date): ExamPhase {
  if (now < new Date(exam.starts_at)) return "upcoming"
  return now < new Date(exam.ends_at) ? "open" : "closed"
}

export type StudentAction = "start" | "resume" | "result" | "waiting" | "missed" | "upcoming"

export function studentAction(exam: StudentExam, now: Date): StudentAction {
  const phase = examPhase(exam, now)
  const { state } = exam.attempt
  if (state === "submitted") return exam.results_published ? "result" : "waiting"
  if (state === "in_progress") return phase === "open" ? "resume" : "waiting"
  if (phase === "upcoming") return "upcoming"
  return phase === "open" ? "start" : "missed"
}

export const ACTION_LABELS: Record<StudentAction, string> = {
  start: "Belum dikerjakan",
  resume: "Sedang dikerjakan",
  result: "Nilai terbit",
  waiting: "Menunggu nilai",
  missed: "Tidak dikerjakan",
  upcoming: "Belum dibuka",
}

export function isAnswered(question: Pick<AttemptQuestion, "selected_position" | "answer_text">) {
  return question.selected_position !== null || Boolean(question.answer_text?.trim())
}

export function remainingMs(deadline: string, clockOffsetMs: number, now: number) {
  return Math.max(0, new Date(deadline).getTime() - (now + clockOffsetMs))
}

export function formatRemaining(ms: number) {
  const total = Math.ceil(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (value: number) => String(value).padStart(2, "0")
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}

export function sortByPhase(exams: StudentExam[], now: Date) {
  const order: Record<ExamPhase, number> = { open: 0, upcoming: 1, closed: 2 }
  return [...exams].sort((a, b) => {
    const diff = order[examPhase(a, now)] - order[examPhase(b, now)]
    if (diff) return diff
    const time = new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
    return examPhase(a, now) === "closed" ? -time : time
  })
}
