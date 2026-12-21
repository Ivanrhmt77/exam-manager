import { describe, expect, it } from "vitest"
import {
  draftFromCandidate,
  durationSeconds,
  emptyGenerationDraft,
  formatDuration,
  generationDraftToInput,
  isRunning,
  pendingCount,
  generationSources,
  materialName,
  topicNames,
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
  material: { id: "m1", name: "Pertemuan 3" },
  topics: [{ id: "t1", name: "Normalisasi" }],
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
    expect(materialName(generation())).toBe("Pertemuan 3")
    expect(materialName(generation({ material: null }))).toBe("Materi dihapus")
    expect(topicNames(generation())).toBe("Normalisasi")
    expect(topicNames(generation({ topics: [] }))).toBe("Semua topik")
  })

  it("groups topics with chunks by material", () => {
    const topic = (id: string, name: string, materials: [string, string, number][]) => ({
      id,
      course_id: "c",
      name,
      description: null,
      created_at: "",
      updated_at: "",
      material_count: materials.length,
      chunk_count: 0,
      question_count: 0,
      materials: materials.map(([material_id, material_title, chunk_count]) => ({
        material_id,
        material_title,
        chunk_count,
        start_page: null,
        end_page: null,
      })),
      merged: [],
    })
    const sources = generationSources([
      topic("t1", "Kinematika", [["m2", "Mekanika", 4], ["m1", "Dasar", 2]]),
      topic("t2", "Dinamika", [["m2", "Mekanika", 3]]),
      topic("t3", "Kosong", [["m1", "Dasar", 0]]),
    ])
    expect(sources.map((m) => [m.title, m.topics.map((t) => t.name)])).toEqual([
      ["Dasar", ["Kinematika"]],
      ["Mekanika", ["Kinematika", "Dinamika"]],
    ])
  })

  it("validates the generation form", () => {
    const draft = emptyGenerationDraft()
    expect(validateGenerationDraft(draft)).toEqual({
      material_id: "Pilih materi.",
    })
    expect(validateGenerationDraft({ ...draft, material_id: "m", question_count: "11" }).question_count).toBeDefined()
    expect(
      validateGenerationDraft({
        ...draft,
        material_id: "m",
        question_count: "2.5",
      }).question_count,
    ).toBeDefined()
    expect(
      validateGenerationDraft({
        ...draft,
        material_id: "m",
        question_count: "10",
      }),
    ).toEqual({})
  })

  it("builds the generation request", () => {
    const input = generationDraftToInput({
      ...emptyGenerationDraft(),
      material_id: "m1",
      topic_ids: ["t1", "t2"],
      bloom_level: "apply",
      question_count: "7",
    })
    expect(input).toEqual({
      material_id: "m1",
      topic_ids: ["t1", "t2"],
      question_type: "multiple_choice",
      difficulty: "medium",
      bloom_level: "apply",
      question_count: 7,
    })
    expect(generationDraftToInput({ ...emptyGenerationDraft(), material_id: "m" }).bloom_level).toBeNull()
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
