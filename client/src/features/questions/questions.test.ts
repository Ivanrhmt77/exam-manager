import { describe, expect, it } from "vitest"
import {
  changeType,
  draftFromQuestion,
  draftToInput,
  emptyDraft,
  filterParams,
  hasActiveFilters,
  materialLabel,
  optionLetter,
  readFilters,
  removeOption,
  topicLabel,
  validateDraft,
  type Question,
  type QuestionDraft,
} from "@/features/questions/questions"

const question = (overrides: Partial<Question> = {}): Question => ({
  id: "q",
  course_id: "c",
  question_type: "multiple_choice",
  difficulty: "easy",
  bloom_level: null,
  question_text: "Soal",
  answer_key: null,
  accepted_answers: [],
  keywords: [],
  explanation: null,
  rubric: null,
  source: "manual",
  topic: null,
  topic_name_snapshot: null,
  material: null,
  material_title_snapshot: null,
  options: [
    { id: "a", position: 1, content: "Satu", is_correct: false },
    { id: "b", position: 2, content: "Dua", is_correct: true },
  ],
  created_at: "",
  updated_at: "",
  ...overrides,
})

const draft = (overrides: Partial<QuestionDraft> = {}): QuestionDraft => ({
  ...emptyDraft(),
  question_text: "Apa itu basis data?",
  options: ["A", "B", "C"],
  correct: 0,
  ...overrides,
})

describe("question drafts", () => {
  it("accepts a complete multiple choice draft", () => {
    expect(validateDraft(draft())).toEqual({})
  })

  it("rejects invalid multiple choice options", () => {
    expect(validateDraft(draft({ options: ["A"] })).options).toBe("Isi minimal 2 pilihan jawaban.")
    expect(validateDraft(draft({ options: ["A", " "] })).options).toBe("Pilihan jawaban tidak boleh kosong.")
    expect(validateDraft(draft({ options: ["A", "a "] })).options).toBe("Pilihan jawaban tidak boleh sama.")
    expect(validateDraft(draft({ correct: null })).options).toBe("Tandai satu jawaban benar.")
  })

  it("requires question text and answer keys per type", () => {
    expect(validateDraft(draft({ question_text: "  " })).question_text).toBe("Teks soal wajib diisi.")
    expect(validateDraft(draft({ question_type: "true_false" })).answer_key).toBe("Pilih kunci jawaban.")
    expect(validateDraft(draft({ question_type: "true_false", answer_key: "false" }))).toEqual({})
    expect(validateDraft(draft({ question_type: "short_answer", answer_key: " " })).answer_key).toBe(
      "Kunci jawaban wajib diisi.",
    )
    expect(validateDraft(draft({ question_type: "short_answer", answer_key: "x".repeat(256) })).answer_key).toBeDefined()
    expect(validateDraft(draft({ question_type: "essay" }))).toEqual({})
  })

  it("sends only the fields of the chosen type", () => {
    const mc = draftToInput(draft({ answer_key: "sisa", rubric: "sisa", correct: 1, topic_id: "t" }))
    expect(mc.answer_key).toBeNull()
    expect(mc.rubric).toBeNull()
    expect(mc.topic_id).toBe("t")
    expect(mc.material_id).toBeNull()
    expect(mc.options).toEqual([
      { content: "A", is_correct: false },
      { content: "B", is_correct: true },
      { content: "C", is_correct: false },
    ])
    const essay = draftToInput(draft({ question_type: "essay", answer_key: " ", rubric: " Rubrik ", bloom_level: "apply" }))
    expect(essay).toMatchObject({ options: [], answer_key: null, rubric: "Rubrik", bloom_level: "apply" })
  })

  it("validates and sends alternative short answers", () => {
    const short = (accepted_answers: string) =>
      draft({ question_type: "short_answer", answer_key: "SQL", accepted_answers })
    expect(validateDraft(short("structured query language\n\n  sql bahasa  "))).toEqual({})
    expect(validateDraft(short("abc\nABC ")).accepted_answers).toBe("Jawaban alternatif tidak boleh sama.")
    expect(validateDraft(short("sql")).accepted_answers).toBe("Jawaban alternatif tidak boleh sama dengan kunci jawaban.")
    expect(validateDraft(short(Array.from({ length: 11 }, (_, i) => `j${i}`).join("\n"))).accepted_answers).toBe(
      "Jawaban alternatif maksimal 10.",
    )
    expect(draftToInput(short(" a \n\nb")).accepted_answers).toEqual(["a", "b"])
    expect(draftToInput(draft({ question_type: "essay", accepted_answers: "a" })).accepted_answers).toEqual([])
    expect(draftFromQuestion(question({ question_type: "short_answer", accepted_answers: ["x", "y"] })).accepted_answers).toBe(
      "x\ny",
    )
  })

  it("parses, validates, and formats essay keywords", () => {
    const essay = (keywords: string) => draft({ question_type: "essay", keywords })
    expect(validateDraft(essay("primary key, kunci primer, PK\n\n unik ,"))).toEqual({})
    expect(draftToInput(essay("primary key, kunci primer, PK\n\n unik ,")).keywords).toEqual([
      { keyword: "primary key", synonyms: ["kunci primer", "PK"] },
      { keyword: "unik", synonyms: [] },
    ])
    expect(validateDraft(essay("PK, pk")).keywords).toBe("Sinonim tidak boleh sama dengan kata kuncinya.")
    expect(validateDraft(essay("PK\npk, kunci")).keywords).toBe("Kata kunci tidak boleh sama.")
    expect(validateDraft(essay(Array.from({ length: 16 }, (_, i) => `k${i}`).join("\n"))).keywords).toBe(
      "Kata kunci maksimal 15.",
    )
    expect(validateDraft(draft({ question_type: "short_answer", answer_key: "x", keywords: "PK, pk" })).keywords).toBeUndefined()
    expect(draftToInput(draft({ question_type: "short_answer", answer_key: "x", keywords: "a" })).keywords).toEqual([])
    const saved = question({ question_type: "essay", keywords: [{ keyword: "PK", synonyms: ["primary key"] }, { keyword: "unik", synonyms: [] }] })
    expect(draftFromQuestion(saved).keywords).toBe("PK, primary key\nunik")
  })

  it("clears the answer when switching to or from true/false", () => {
    expect(changeType(draft({ question_type: "true_false", answer_key: "true" }), "short_answer").answer_key).toBe("")
    expect(changeType(draft({ question_type: "short_answer", answer_key: "SQL" }), "essay").answer_key).toBe("SQL")
  })

  it("keeps the correct option when another option is removed", () => {
    expect(removeOption(draft({ correct: 2 }), 0)).toMatchObject({ options: ["B", "C"], correct: 1 })
    expect(removeOption(draft({ correct: 1 }), 1).correct).toBeNull()
  })

  it("builds a draft from a saved question", () => {
    const saved = question({ topic: { id: "t", name: "Topik", in_materials: true } })
    expect(draftFromQuestion(saved)).toMatchObject({ options: ["Satu", "Dua"], correct: 1, topic_id: "t", material_id: "" })
    expect(draftFromQuestion(question({ question_type: "true_false", answer_key: "true", options: [] })).answer_key).toBe("true")
  })

  it("labels options with letters", () => {
    expect([0, 1, 9].map(optionLetter)).toEqual(["A", "B", "J"])
  })
})

describe("question sources", () => {
  it("marks deleted or unused topics and materials", () => {
    expect(topicLabel(question())).toBeNull()
    expect(topicLabel(question({ topic: { id: "t", name: "SQL", in_materials: true } }))).toEqual({ name: "SQL", note: null })
    expect(topicLabel(question({ topic: { id: "t", name: "SQL", in_materials: false } }))?.note).toBe("tidak ada di materi")
    expect(topicLabel(question({ topic_name_snapshot: "Lama" }))).toEqual({ name: "Lama", note: "topik dihapus" })
    expect(materialLabel(question({ material_title_snapshot: "Bab 1" }))).toEqual({ name: "Bab 1", note: "materi dihapus" })
    expect(materialLabel(question({ material: { id: "m", title: "Bab 2" } }))).toEqual({ name: "Bab 2", note: null })
  })
})

describe("question filters", () => {
  it("reads filters from the URL and builds query params", () => {
    const filters = readFilters(new URLSearchParams("q=%20sql%20&question_type=essay&page=3"))
    expect(filters).toMatchObject({ q: " sql ", question_type: "essay", topic_id: "", page: 3 })
    expect(hasActiveFilters(filters)).toBe(true)
    expect(filterParams(filters, 20)).toEqual({ page: 3, page_size: 20, q: "sql", question_type: "essay" })
  })

  it("falls back to the first page without filters", () => {
    const filters = readFilters(new URLSearchParams("page=abc"))
    expect(filters.page).toBe(1)
    expect(hasActiveFilters(filters)).toBe(false)
  })
})
