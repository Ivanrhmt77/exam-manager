import {
  emptyDraft,
  formatKeywords,
  type BloomLevel,
  type Difficulty,
  type Keyword,
  type QuestionDraft,
  type QuestionType,
} from "@/features/questions/questions"

export type GenerationStatus = "pending" | "processing" | "completed" | "failed"
export type ReviewStatus = "pending" | "accepted" | "rejected"
export type Ref = { id: string; name: string }

export type CandidateOption = {
  position: number
  content: string
  is_correct: boolean
}

export type Candidate = {
  id: string
  position: number
  question_text: string
  options: CandidateOption[]
  answer_key: string | null
  accepted_answers: string[]
  explanation: string | null
  rubric: string | null
  keywords: Keyword[]
  source_quote: string | null
  source_chunk: {
    id: string
    content: string
    page_number: number | null
    material: Ref | null
  } | null
  topic: Ref | null
  review_status: ReviewStatus
  is_edited: boolean
  reviewed_at: string | null
  question_id: string | null
  warnings: string[]
}

export type Generation = {
  id: string
  course_id: string
  question_type: QuestionType
  difficulty: Difficulty
  bloom_level: BloomLevel | null
  question_count: number
  topic: Ref | null
  status: GenerationStatus
  error_message: string | null
  created_at: string
  started_at: string | null
  completed_at: string | null
  candidate_count: number
  accepted_count: number
  rejected_count: number
}

export type GenerationDetail = Generation & { candidates: Candidate[] }

export type GenerationInput = {
  topic_id: string
  question_type: QuestionType
  difficulty: Difficulty
  bloom_level: BloomLevel | null
  question_count: number
}

export type CandidateInput = {
  question_text: string
  answer_key: string | null
  accepted_answers: string[]
  explanation: string | null
  rubric: string | null
  keywords: Keyword[]
  options: { content: string; is_correct: boolean }[]
}

export const MIN_COUNT = 1
export const MAX_COUNT = 10
export const DEFAULT_COUNT = 5

export const GENERATION_STATUS_LABELS: Record<GenerationStatus, string> = {
  pending: "Menunggu",
  processing: "Diproses",
  completed: "Selesai",
  failed: "Gagal",
}

export const GENERATION_STATUS_TONES = {
  pending: "neutral",
  processing: "primary",
  completed: "success",
  failed: "danger",
} as const satisfies Record<GenerationStatus, string>

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: "Belum direview",
  accepted: "Diterima",
  rejected: "Ditolak",
}

export const REVIEW_STATUS_TONES = {
  pending: "neutral",
  accepted: "success",
  rejected: "danger",
} as const satisfies Record<ReviewStatus, string>

export function isRunning(status: GenerationStatus) {
  return status === "pending" || status === "processing"
}

export function topicName(generation: Generation) {
  return generation.topic?.name ?? "Topik dihapus"
}

export function pendingCount(generation: Generation) {
  return generation.candidate_count - generation.accepted_count - generation.rejected_count
}

export function durationSeconds(generation: Generation) {
  if (!generation.started_at || !generation.completed_at) return null
  return Math.max(0, Math.round((Date.parse(generation.completed_at) - Date.parse(generation.started_at)) / 1000))
}

export function formatDuration(seconds: number | null) {
  if (seconds === null) return "-"
  if (seconds < 60) return `${seconds} detik`
  return `${Math.floor(seconds / 60)} mnt ${seconds % 60} dtk`
}

export function draftFromCandidate(candidate: Candidate, type: QuestionType): QuestionDraft {
  const multipleChoice = type === "multiple_choice"
  const correct = candidate.options.findIndex((option) => option.is_correct)
  return {
    ...emptyDraft(),
    question_type: type,
    question_text: candidate.question_text,
    answer_key: candidate.answer_key ?? "",
    accepted_answers: candidate.accepted_answers.join("\n"),
    explanation: candidate.explanation ?? "",
    rubric: candidate.rubric ?? "",
    keywords: formatKeywords(candidate.keywords),
    options: multipleChoice ? candidate.options.map((option) => option.content) : emptyDraft().options,
    correct: multipleChoice && correct >= 0 ? correct : null,
  }
}

export type GenerationDraft = {
  topic_id: string
  question_type: QuestionType
  difficulty: Difficulty
  bloom_level: BloomLevel | ""
  question_count: string
}

export function emptyGenerationDraft(): GenerationDraft {
  return {
    topic_id: "",
    question_type: "multiple_choice",
    difficulty: "medium",
    bloom_level: "",
    question_count: String(DEFAULT_COUNT),
  }
}

export type GenerationErrors = Partial<Record<"topic_id" | "question_count", string>>

export function validateGenerationDraft(draft: GenerationDraft): GenerationErrors {
  const errors: GenerationErrors = {}
  if (!draft.topic_id) errors.topic_id = "Pilih topik."
  const count = Number(draft.question_count)
  if (!Number.isInteger(count) || count < MIN_COUNT || count > MAX_COUNT)
    errors.question_count = `Jumlah soal ${MIN_COUNT}–${MAX_COUNT}.`
  return errors
}

export function generationDraftToInput(draft: GenerationDraft): GenerationInput {
  return {
    topic_id: draft.topic_id,
    question_type: draft.question_type,
    difficulty: draft.difficulty,
    bloom_level: draft.bloom_level || null,
    question_count: Number(draft.question_count),
  }
}
