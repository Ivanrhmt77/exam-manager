import {
  emptyDraft,
  formatKeywords,
  type BloomLevel,
  type Difficulty,
  type Keyword,
  type QuestionDraft,
  type QuestionType,
} from "@/features/questions/questions"
import type { TopicDetail } from "@/features/topics/api"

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
  material: Ref | null
  topics: Ref[]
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
  material_id: string
  topic_ids: string[]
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
  pending: "Belum di-review",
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

export function materialName(generation: Generation) {
  return generation.material?.name ?? "Materi dihapus"
}

export function topicNames(generation: Generation) {
  return generation.topics.length > 0 ? generation.topics.map((topic) => topic.name).join(", ") : "Semua topik"
}

export type SourceTopic = { id: string; name: string; chunk_count: number }
export type SourceMaterial = { id: string; title: string; topics: SourceTopic[] }

export function generationSources(topics: TopicDetail[]): SourceMaterial[] {
  const materials = new Map<string, SourceMaterial>()
  for (const topic of topics) {
    for (const item of topic.materials) {
      if (item.chunk_count === 0) continue
      const material = materials.get(item.material_id) ?? {
        id: item.material_id,
        title: item.material_title,
        topics: [],
      }
      material.topics.push({ id: topic.id, name: topic.name, chunk_count: item.chunk_count })
      materials.set(item.material_id, material)
    }
  }
  return [...materials.values()].sort((a, b) => a.title.localeCompare(b.title, "id"))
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
  material_id: string
  topic_ids: string[]
  question_type: QuestionType
  difficulty: Difficulty
  bloom_level: BloomLevel | ""
  question_count: string
}

export function emptyGenerationDraft(): GenerationDraft {
  return {
    material_id: "",
    topic_ids: [],
    question_type: "multiple_choice",
    difficulty: "medium",
    bloom_level: "",
    question_count: String(DEFAULT_COUNT),
  }
}

export type GenerationErrors = Partial<Record<"material_id" | "question_count", string>>

export function validateGenerationDraft(draft: GenerationDraft): GenerationErrors {
  const errors: GenerationErrors = {}
  if (!draft.material_id) errors.material_id = "Pilih materi."
  const count = Number(draft.question_count)
  if (!Number.isInteger(count) || count < MIN_COUNT || count > MAX_COUNT)
    errors.question_count = `Jumlah soal ${MIN_COUNT}–${MAX_COUNT}.`
  return errors
}

export function generationDraftToInput(draft: GenerationDraft): GenerationInput {
  return {
    material_id: draft.material_id,
    topic_ids: draft.topic_ids,
    question_type: draft.question_type,
    difficulty: draft.difficulty,
    bloom_level: draft.bloom_level || null,
    question_count: Number(draft.question_count),
  }
}
