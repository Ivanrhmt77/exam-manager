export type QuestionType = "multiple_choice" | "true_false" | "short_answer" | "essay"
export type Difficulty = "easy" | "medium" | "hard"
export type BloomLevel = "remember" | "understand" | "apply" | "analyze" | "evaluate" | "create"
export type QuestionSource = "ai" | "manual"

export type Keyword = { keyword: string; synonyms: string[] }

export type QuestionOption = {
  id: string
  position: number
  content: string
  is_correct: boolean
}

export type Question = {
  id: string
  course_id: string
  question_type: QuestionType
  difficulty: Difficulty
  bloom_level: BloomLevel | null
  question_text: string
  answer_key: string | null
  accepted_answers: string[]
  keywords: Keyword[]
  explanation: string | null
  rubric: string | null
  source: QuestionSource
  topic: { id: string; name: string; in_materials: boolean } | null
  topic_name_snapshot: string | null
  material: { id: string; title: string } | null
  material_title_snapshot: string | null
  options: QuestionOption[]
  created_at: string
  updated_at: string
}

export type QuestionPage = {
  items: Question[]
  total: number
  page: number
  page_size: number
}

export type QuestionInput = {
  question_type: QuestionType
  difficulty: Difficulty
  bloom_level: BloomLevel | null
  question_text: string
  answer_key: string | null
  accepted_answers: string[]
  keywords: Keyword[]
  explanation: string | null
  rubric: string | null
  topic_id: string | null
  material_id: string | null
  options: { content: string; is_correct: boolean }[]
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: "Pilihan Ganda",
  true_false: "Benar/Salah",
  short_answer: "Isian Singkat",
  essay: "Esai",
}

export const QUESTION_TYPE_TONES = {
  multiple_choice: "primary",
  true_false: "warning",
  short_answer: "success",
  essay: "violet",
} as const

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: "Mudah",
  medium: "Sedang",
  hard: "Sulit",
}

export const BLOOM_LABELS: Record<BloomLevel, string> = {
  remember: "C1 Mengingat",
  understand: "C2 Memahami",
  apply: "C3 Menerapkan",
  analyze: "C4 Menganalisis",
  evaluate: "C5 Mengevaluasi",
  create: "C6 Mencipta",
}

export const SOURCE_LABELS: Record<QuestionSource, string> = {
  ai: "AI",
  manual: "Manual",
}

export const MIN_OPTIONS = 2
export const MAX_OPTIONS = 10
export const DEFAULT_OPTIONS = 4
export const SHORT_ANSWER_MAX = 255
export const MAX_ACCEPTED_ANSWERS = 10
export const MAX_KEYWORDS = 15
export const MAX_SYNONYMS = 10
export const KEYWORD_MAX = 100

export function toOptions<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))
}

export function optionLetter(index: number) {
  return String.fromCharCode(65 + index)
}

export function trueFalseLabel(answer: string | null) {
  if (answer === "true") return "Benar"
  if (answer === "false") return "Salah"
  return "-"
}

export type SourceLabel = { name: string; note: string | null }

export function topicLabel(question: Question): SourceLabel | null {
  if (question.topic) return { name: question.topic.name, note: question.topic.in_materials ? null : "tidak ada di materi" }
  if (question.topic_name_snapshot) return { name: question.topic_name_snapshot, note: "topik dihapus" }
  return null
}

export function materialLabel(question: Question): SourceLabel | null {
  if (question.material) return { name: question.material.title, note: null }
  if (question.material_title_snapshot) return { name: question.material_title_snapshot, note: "materi dihapus" }
  return null
}

export type QuestionDraft = {
  question_type: QuestionType
  difficulty: Difficulty
  bloom_level: BloomLevel | ""
  question_text: string
  answer_key: string
  accepted_answers: string
  explanation: string
  rubric: string
  keywords: string
  topic_id: string
  material_id: string
  options: string[]
  correct: number | null
}

export function emptyDraft(): QuestionDraft {
  return {
    question_type: "multiple_choice",
    difficulty: "medium",
    bloom_level: "",
    question_text: "",
    answer_key: "",
    accepted_answers: "",
    explanation: "",
    rubric: "",
    keywords: "",
    topic_id: "",
    material_id: "",
    options: Array.from({ length: DEFAULT_OPTIONS }, () => ""),
    correct: null,
  }
}

export function draftFromQuestion(question: Question): QuestionDraft {
  const multipleChoice = question.question_type === "multiple_choice"
  const correct = question.options.findIndex((option) => option.is_correct)
  return {
    question_type: question.question_type,
    difficulty: question.difficulty,
    bloom_level: question.bloom_level ?? "",
    question_text: question.question_text,
    answer_key: question.answer_key ?? "",
    accepted_answers: question.accepted_answers.join("\n"),
    explanation: question.explanation ?? "",
    rubric: question.rubric ?? "",
    keywords: formatKeywords(question.keywords),
    topic_id: question.topic?.id ?? "",
    material_id: question.material?.id ?? "",
    options: multipleChoice ? question.options.map((option) => option.content) : emptyDraft().options,
    correct: multipleChoice && correct >= 0 ? correct : null,
  }
}

export function changeType(draft: QuestionDraft, question_type: QuestionType): QuestionDraft {
  const touchesTrueFalse = draft.question_type === "true_false" || question_type === "true_false"
  return { ...draft, question_type, answer_key: touchesTrueFalse ? "" : draft.answer_key }
}

export function removeOption(draft: QuestionDraft, index: number): QuestionDraft {
  const options = draft.options.filter((_, i) => i !== index)
  let correct = draft.correct
  if (correct === index) correct = null
  else if (correct !== null && correct > index) correct -= 1
  return { ...draft, options, correct }
}

export type DraftErrors = Partial<
  Record<"question_text" | "answer_key" | "accepted_answers" | "keywords" | "options", string>
>

export function parseAcceptedAnswers(value: string) {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
}

export function formatKeywords(keywords: Keyword[]) {
  return keywords.map((item) => [item.keyword, ...item.synonyms].join(", ")).join("\n")
}

export function parseKeywords(value: string): Keyword[] {
  return value
    .split("\n")
    .map((line) => line.split(",").map((term) => term.trim()).filter(Boolean))
    .filter((terms) => terms.length > 0)
    .map(([keyword, ...synonyms]) => ({ keyword, synonyms }))
}

function keywordsError(value: string) {
  const keywords = parseKeywords(value)
  if (keywords.length > MAX_KEYWORDS) return `Kata kunci maksimal ${MAX_KEYWORDS}.`
  if (keywords.some((item) => item.synonyms.length > MAX_SYNONYMS)) return `Sinonim maksimal ${MAX_SYNONYMS} per kata kunci.`
  const terms = keywords.map((item) => [item.keyword, ...item.synonyms])
  if (terms.flat().some((term) => term.length > KEYWORD_MAX)) return `Tiap kata kunci maksimal ${KEYWORD_MAX} karakter.`
  if (terms.some((line) => new Set(line.map((term) => term.toLowerCase())).size !== line.length))
    return "Sinonim tidak boleh sama dengan kata kuncinya."
  const lowered = keywords.map((item) => item.keyword.toLowerCase())
  if (new Set(lowered).size !== lowered.length) return "Kata kunci tidak boleh sama."
  return undefined
}

export function validateDraft(draft: QuestionDraft): DraftErrors {
  const errors: DraftErrors = {}
  if (!draft.question_text.trim()) errors.question_text = "Teks soal wajib diisi."
  const answer = draft.answer_key.trim()
  if (draft.question_type === "multiple_choice") {
    const options = draft.options.map((option) => option.trim())
    if (options.length < MIN_OPTIONS) errors.options = `Isi minimal ${MIN_OPTIONS} pilihan jawaban.`
    else if (options.some((option) => !option)) errors.options = "Pilihan jawaban tidak boleh kosong."
    else if (new Set(options.map((option) => option.toLowerCase())).size !== options.length)
      errors.options = "Pilihan jawaban tidak boleh sama."
    else if (draft.correct === null || draft.correct >= options.length) errors.options = "Tandai satu jawaban benar."
  }
  if (draft.question_type === "true_false" && answer !== "true" && answer !== "false")
    errors.answer_key = "Pilih kunci jawaban."
  if (draft.question_type === "short_answer") {
    if (!answer) errors.answer_key = "Kunci jawaban wajib diisi."
    else if (answer.length > SHORT_ANSWER_MAX) errors.answer_key = `Kunci jawaban maksimal ${SHORT_ANSWER_MAX} karakter.`
    const accepted = parseAcceptedAnswers(draft.accepted_answers)
    const lowered = accepted.map((item) => item.toLowerCase())
    if (accepted.length > MAX_ACCEPTED_ANSWERS)
      errors.accepted_answers = `Jawaban alternatif maksimal ${MAX_ACCEPTED_ANSWERS}.`
    else if (accepted.some((item) => item.length > SHORT_ANSWER_MAX))
      errors.accepted_answers = `Tiap jawaban alternatif maksimal ${SHORT_ANSWER_MAX} karakter.`
    else if (new Set(lowered).size !== lowered.length) errors.accepted_answers = "Jawaban alternatif tidak boleh sama."
    else if (answer && lowered.includes(answer.toLowerCase()))
      errors.accepted_answers = "Jawaban alternatif tidak boleh sama dengan kunci jawaban."
  }
  if (draft.question_type === "essay") {
    const found = keywordsError(draft.keywords)
    if (found) errors.keywords = found
  }
  return errors
}

function optional(value: string) {
  return value.trim() || null
}

export function draftToInput(draft: QuestionDraft): QuestionInput {
  const type = draft.question_type
  return {
    question_type: type,
    difficulty: draft.difficulty,
    bloom_level: draft.bloom_level || null,
    question_text: draft.question_text.trim(),
    answer_key: type === "multiple_choice" ? null : optional(draft.answer_key),
    accepted_answers: type === "short_answer" ? parseAcceptedAnswers(draft.accepted_answers) : [],
    keywords: type === "essay" ? parseKeywords(draft.keywords) : [],
    explanation: optional(draft.explanation),
    rubric: type === "essay" ? optional(draft.rubric) : null,
    topic_id: draft.topic_id || null,
    material_id: draft.material_id || null,
    options:
      type === "multiple_choice"
        ? draft.options.map((content, index) => ({ content: content.trim(), is_correct: index === draft.correct }))
        : [],
  }
}

export type QuestionFilters = {
  q: string
  topic_id: string
  material_id: string
  question_type: string
  difficulty: string
  source: string
  page: number
}

export const FILTER_KEYS = ["topic_id", "material_id", "question_type", "difficulty", "source"] as const

export function readFilters(params: URLSearchParams): QuestionFilters {
  const page = Number(params.get("page"))
  return {
    q: params.get("q") ?? "",
    topic_id: params.get("topic_id") ?? "",
    material_id: params.get("material_id") ?? "",
    question_type: params.get("question_type") ?? "",
    difficulty: params.get("difficulty") ?? "",
    source: params.get("source") ?? "",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

export function hasActiveFilters(filters: QuestionFilters) {
  return Boolean(filters.q.trim()) || FILTER_KEYS.some((key) => filters[key])
}

export function filterParams(filters: QuestionFilters, pageSize: number) {
  const params: Record<string, string | number> = { page: filters.page, page_size: pageSize }
  if (filters.q.trim()) params.q = filters.q.trim()
  for (const key of FILTER_KEYS) if (filters[key]) params[key] = filters[key]
  return params
}
