import { describe, expect, it } from "vitest"
import {
  formatPercent,
  formatPoints,
  itemFromBank,
  itemsFromSet,
  moveItem,
  orderItems,
  parsePoints,
  pointsError,
  rowsFromRules,
  rowsToRules,
  rowsValid,
  sameItems,
  toPayload,
  totalPoints,
  type EditorItem,
  type QuestionSet,
} from "@/features/question-sets/questionSets"

const item = (key: string, overrides: Partial<EditorItem> = {}): EditorItem => ({
  question_id: key,
  points: "10",
  question_type: "multiple_choice",
  difficulty: "medium",
  topic_name: null,
  question_text: key,
  ...overrides,
})

const questionSet = (overrides: Partial<QuestionSet> = {}): QuestionSet => ({
  id: "p1",
  title: "Paket",
  description: null,
  question_count: 0,
  total_points: "0",
  exam_count: 0,
  created_at: "",
  updated_at: "",
  assembly_rules: null,
  items: [],
  ...overrides,
})

describe("points", () => {
  it("parses decimal commas and formats without trailing zeros", () => {
    expect(parsePoints(" 2,5 ")).toBe(2.5)
    expect(formatPoints("10.00")).toBe("10")
    expect(formatPoints("33.335")).toBe("33,34")
    expect(formatPoints(7.5)).toBe("7,5")
  })

  it("rejects invalid weights", () => {
    expect(pointsError("")).toBe("Isi bobot berupa angka.")
    expect(pointsError("abc")).toBe("Isi bobot berupa angka.")
    expect(pointsError("0")).toBe("Bobot harus lebih dari 0.")
    expect(pointsError("1000")).toBe("Bobot maksimal 999.")
    expect(pointsError("1,234")).toBe("Bobot maksimal dua angka di belakang koma.")
    expect(pointsError("12,5")).toBeNull()
  })

  it("sums valid weights and formats percentages", () => {
    expect(totalPoints([{ points: "10" }, { points: "2,5" }, { points: "x" }])).toBe(12.5)
    expect(formatPercent(1, 3)).toBe("33,33%")
    expect(formatPercent(5, 0)).toBe("0%")
  })
})


describe("editor items", () => {
  it("builds items from a set and payloads in order", () => {
    const saved = questionSet({
      items: [
        { ...item("q1", { question_type: "essay", difficulty: "hard", question_text: "A" }), position: 1, points: "10.00" },
        { ...item("q2", { question_type: "true_false", topic_name: "SQL", question_text: "B" }), position: 2, points: "5.50" },
      ],
    })
    const items = [...itemsFromSet(saved), itemFromBank({ ...item("q9") }, "4")]
    expect(items[1]).toMatchObject({ question_id: "q2", points: "5,5" })
    expect(toPayload(items)).toEqual([
      { question_id: "q1", points: 10 },
      { question_id: "q2", points: 5.5 },
      { question_id: "q9", points: 4 },
    ])
    expect(sameItems(itemsFromSet(saved), items.slice(0, 2))).toBe(true)
    expect(sameItems(itemsFromSet(saved), [items[1], items[0]])).toBe(false)
    expect(sameItems(itemsFromSet(saved), [items[0], { ...items[1], points: "6" }])).toBe(false)
  })

  it("moves items within bounds", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"])
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"])
  })

  it("orders by type, difficulty and topic", () => {
    const items = [
      item("e", { question_type: "essay", difficulty: "hard", topic_name: null }),
      item("t", { question_type: "true_false", difficulty: "easy", topic_name: "SQL" }),
      item("m", { question_type: "multiple_choice", difficulty: "medium", topic_name: "Entitas" }),
    ]
    const keys = (list: EditorItem[]) => list.map((entry) => entry.question_id)
    const random = () => 0.5
    expect(keys(orderItems(items, "type", random))).toEqual(["m", "t", "e"])
    expect(keys(orderItems(items, "difficulty", random))).toEqual(["t", "m", "e"])
    expect(keys(orderItems(items, "topic", random))).toEqual(["m", "t", "e"])
    expect(keys(orderItems(items, "random", random)).sort()).toEqual(["e", "m", "t"])
  })
})

describe("assembly rules", () => {
  it("converts rows to rules and back", () => {
    const rows = rowsFromRules([
      { topic_id: "t1", question_type: "essay", difficulty: null, count: 2, points: "15.00" },
    ])
    expect(rows[0]).toMatchObject({ topic_id: "t1", difficulty: "", count: "2", points: "15" })
    expect(rowsValid(rows)).toBe(true)
    expect(rowsToRules([{ ...rows[0], points: "7,5" }])).toEqual([
      { topic_id: "t1", question_type: "essay", difficulty: null, count: 2, points: "7.5" },
    ])
    expect(rowsFromRules(null)).toHaveLength(1)
    expect(rowsValid([{ ...rows[0], count: "0" }])).toBe(false)
    expect(rowsValid([])).toBe(false)
  })
})
