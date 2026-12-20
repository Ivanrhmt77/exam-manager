import type { Difficulty, QuestionType } from "@/features/questions/questions"

export type QuestionSetSummary = {
  id: string
  title: string
  description: string | null
  question_count: number
  total_points: string
  exam_count: number
  created_at: string
  updated_at: string
}

export type QuestionSetItem = {
  question_id: string
  position: number
  points: string
  question_type: QuestionType
  difficulty: Difficulty
  topic_name: string | null
  question_text: string
}

export type AssemblyRule = {
  topic_id: string | null
  question_type: QuestionType
  difficulty: Difficulty | null
  count: number
  points: string
}

export type QuestionSet = QuestionSetSummary & {
  assembly_rules: AssemblyRule[] | null
  items: QuestionSetItem[]
}

export type QuestionSetInput = { title: string; description: string | null }

export type AssembledQuestion = {
  question_id: string
  points: string
  question_type: QuestionType
  difficulty: Difficulty
  topic_name: string | null
  question_text: string
  used: boolean
}

export type AssembleResult = { available: number[]; items: AssembledQuestion[] }

export type EditorItem = {
  question_id: string
  points: string
  question_type: QuestionType
  difficulty: Difficulty
  topic_name: string | null
  question_text: string
}

export function itemsFromSet(questionSet: QuestionSet): EditorItem[] {
  return questionSet.items.map((item) => ({
    question_id: item.question_id,
    points: formatPoints(item.points),
    question_type: item.question_type,
    difficulty: item.difficulty,
    topic_name: item.topic_name,
    question_text: item.question_text,
  }))
}

export function itemFromBank(question: Omit<EditorItem, "points">, points: string): EditorItem {
  return {
    question_id: question.question_id,
    points: formatPoints(points),
    question_type: question.question_type,
    difficulty: question.difficulty,
    topic_name: question.topic_name,
    question_text: question.question_text,
  }
}

export function sameItems(a: EditorItem[], b: EditorItem[]) {
  return (
    a.length === b.length &&
    a.every((item, index) => item.question_id === b[index].question_id && item.points === b[index].points)
  )
}

export function toPayload(items: EditorItem[]) {
  return items.map((item) => ({ question_id: item.question_id, points: parsePoints(item.points) }))
}

export function parsePoints(value: string) {
  return Number(value.trim().replace(",", "."))
}

export function formatPoints(value: string | number) {
  const number = typeof value === "number" ? value : parsePoints(value)
  if (!Number.isFinite(number)) return String(value)
  return String(Math.round(number * 100) / 100).replace(".", ",")
}

export function pointsError(value: string) {
  const number = parsePoints(value)
  if (!value.trim() || !Number.isFinite(number)) return "Isi bobot berupa angka."
  if (number <= 0) return "Bobot harus lebih dari 0."
  if (number > 999) return "Bobot maksimal 999."
  if (Math.round(number * 100) !== number * 100) return "Bobot maksimal dua angka di belakang koma."
  return null
}

export function totalPoints(items: Pick<EditorItem, "points">[]) {
  return items.reduce((sum, item) => sum + (Number.isFinite(parsePoints(item.points)) ? parsePoints(item.points) : 0), 0)
}

export function formatPercent(points: number, total: number) {
  if (!total) return "0%"
  return `${(Math.round((points / total) * 10000) / 100).toString().replace(".", ",")}%`
}

export type OrderMode = "random" | "type" | "topic" | "difficulty"

export const ORDER_LABELS: Record<OrderMode, string> = {
  random: "Acak",
  type: "Per tipe soal",
  topic: "Per topik",
  difficulty: "Per tingkat kesulitan",
}

const TYPE_ORDER: QuestionType[] = ["multiple_choice", "true_false", "short_answer", "essay"]
const DIFFICULTY_ORDER: Difficulty[] = ["easy", "medium", "hard"]

export function shuffle<T>(items: T[], random: () => number = Math.random) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function compareTopics(a: string | null, b: string | null) {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a.localeCompare(b, "id")
}

export function orderItems(items: EditorItem[], mode: OrderMode, random: () => number = Math.random) {
  const shuffled = shuffle(items, random)
  if (mode === "random") return shuffled
  return shuffled.sort((a, b) => {
    if (mode === "type") return TYPE_ORDER.indexOf(a.question_type) - TYPE_ORDER.indexOf(b.question_type)
    if (mode === "difficulty") return DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty)
    return compareTopics(a.topic_name, b.topic_name)
  })
}

export function moveItem<T>(items: T[], from: number, to: number) {
  if (to < 0 || to >= items.length) return items
  const result = [...items]
  const [moved] = result.splice(from, 1)
  result.splice(to, 0, moved)
  return result
}

export type RuleRow = {
  key: string
  topic_id: string
  question_type: QuestionType
  difficulty: Difficulty | ""
  count: string
  points: string
}

export const MAX_RULES = 30

let ruleCounter = 0

export function emptyRule(): RuleRow {
  ruleCounter += 1
  return { key: `rule-${ruleCounter}`, topic_id: "", question_type: "multiple_choice", difficulty: "", count: "5", points: "10" }
}

export function rowsFromRules(rules: AssemblyRule[] | null): RuleRow[] {
  if (!rules?.length) return [emptyRule()]
  return rules.map((rule) => ({
    ...emptyRule(),
    topic_id: rule.topic_id ?? "",
    question_type: rule.question_type,
    difficulty: rule.difficulty ?? "",
    count: String(rule.count),
    points: formatPoints(rule.points),
  }))
}

export function countError(value: string) {
  const count = Number(value)
  if (!value.trim() || !Number.isInteger(count) || count < 1 || count > 100) return "Jumlah 1–100."
  return null
}

export function rowsValid(rows: RuleRow[]) {
  return rows.length > 0 && rows.every((row) => !countError(row.count) && !pointsError(row.points))
}

export function rowsToRules(rows: RuleRow[]) {
  return rows.map((row) => ({
    topic_id: row.topic_id || null,
    question_type: row.question_type,
    difficulty: row.difficulty || null,
    count: Number(row.count),
    points: String(parsePoints(row.points)),
  }))
}
