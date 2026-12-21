import { describe, expect, it } from "vitest"
import {
  draftFromCandidate,
  durationSeconds,
  emptyGenerationDraft,
  formatDuration,
  generationDraftToInput,
  isRunning,
  pendingCount,
  topicName,
  validateGenerationDraft,
  type Candidate,
  type Generation,
} from "@/features/generation/generation"
import { draftToInput } from "@/features/questions/questions"

const generation = (overrides: Partial<Generation> = {}): Generation => ({
  id: "g",
  course_id: "c",
  question_type: "multiple_choice",
  difficulty: "medium",
  bloom_level: null,
  question_count: 5,
  topic: { id: "t1", name: "Normalisasi" },
  status: "completed",
  error_message: null,
  created_at: "2026-12-20T01:00:00Z",
  started_at: "2026-12-20T01:00:00Z",
  completed_at: "2026-12-20T01:01:15Z",
  candidate_count: 5,
  accepted_count: 2,
  rejected_count: 1,
  ...overrides,
})

const candidate = (overrides: Partial<Candidate> = {}): Candidate => ({
  id: "k",
  position: 1,
  question_text: "Soal",
  options: [
    { position: 1, content: "A", is_correct: false },
    { position: 2, content: "B", is_correct: true },
  ],
  answer_key: null,
  accepted_answers: [],
  keywords: [],
  explanation: "Karena B",
  rubric: null,
  source_quote: null,
  source_chunk: null,
  topic: null,
  review_status: "pending",
  is_edited: false,
  reviewed_at: null,
  question_id: null,
  warnings: [],
  ...overrides,
})

describe("generation helpers", () => {
  it("detects running generations and pending candidates", () => {
    expect(isRunning("pending")).toBe(true)
    expect(isRunning("processing")).toBe(true)
    expect(isRunning("failed")).toBe(false)
    expect(pendingCount(generation())).toBe(2)
  })

  it("formats duration and topic names", () => {
    expect(durationSeconds(generation())).toBe(75)
    expect(durationSeconds(generation({ completed_at: null }))).toBeNull()
    expect(formatDuration(42)).toBe("42 detik")
    expect(formatDuration(75)).toBe("1 mnt 15 dtk")
    expect(formatDuration(null)).toBe("-")
    expect(topicName(generation())).toBe("Normalisasi")
    expect(topicName(generation({ topic: null }))).toBe("Topik dihapus")
  })

  it("validates the generation form", () => {
    const draft = emptyGenerationDraft()
    expect(validateGenerationDraft(draft)).toEqual({
      topic_id: "Pilih topik.",
    })
    expect(validateGenerationDraft({ ...draft, topic_id: "t", question_count: "11" }).question_count).toBeDefined()
    expect(
      validateGenerationDraft({
        ...draft,
        topic_id: "t",
        question_count: "2.5",
      }).question_count,
    ).toBeDefined()
    expect(
      validateGenerationDraft({
        ...draft,
        topic_id: "t",
        question_count: "10",
      }),
    ).toEqual({})
  })

  it("builds the generation request", () => {
    const input = generationDraftToInput({
      ...emptyGenerationDraft(),
      topic_id: "t1",
      bloom_level: "apply",
      question_count: "7",
    })
    expect(input).toEqual({
      topic_id: "t1",
      question_type: "multiple_choice",
      difficulty: "medium",
      bloom_level: "apply",
      question_count: 7,
    })
    expect(generationDraftToInput({ ...emptyGenerationDraft(), topic_id: "t" }).bloom_level).toBeNull()
  })

  it("turns a candidate into an editable draft", () => {
    const draft = draftFromCandidate(candidate(), "multiple_choice")
    expect(draft.options).toEqual(["A", "B"])
    expect(draft.correct).toBe(1)
    expect(draftToInput(draft).options).toEqual([
      { content: "A", is_correct: false },
      { content: "B", is_correct: true },
    ])
    const essay = draftFromCandidate(
      candidate({
        options: [],
        answer_key: "Jawaban",
        rubric: "1. Poin (100)",
      }),
      "essay",
    )
    expect([essay.question_type, essay.answer_key, essay.rubric, essay.correct]).toEqual([
      "essay",
      "Jawaban",
      "1. Poin (100)",
      null,
    ])
  })
})
