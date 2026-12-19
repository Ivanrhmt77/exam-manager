import { describe, expect, it } from "vitest"
import type { TopicDetail, TopicMaterial } from "@/features/topics/api"
import { emptyTopicIds, linkedMaterialCount, mergedName, otherMaterialCount, questionCount } from "@/features/topics/topics"

const material = (id: string): TopicMaterial => ({
  material_id: id,
  material_title: id,
  chunk_count: 1,
  start_page: null,
  end_page: null,
})

const topic = (id: string, materials: TopicMaterial[], questions = 0): TopicDetail => ({
  id,
  course_id: "c",
  name: id,
  description: null,
  created_at: "",
  updated_at: "",
  material_count: materials.length,
  chunk_count: materials.length,
  question_count: questions,
  materials,
  merged: [],
})

describe("topic helpers", () => {
  it("counts other materials sharing the topic", () => {
    const shared = topic("t", [material("a"), material("b"), material("c")])
    expect(otherMaterialCount(shared, "a")).toBe(2)
    expect(otherMaterialCount(topic("t", [material("a")]), "a")).toBe(0)
    expect(otherMaterialCount(undefined, "a")).toBe(0)
  })

  it("lists topics without materials", () => {
    expect(emptyTopicIds([topic("a", [material("m")]), topic("b", []), topic("c", [])])).toEqual(["b", "c"])
  })

  it("sums questions kept when deleting topics", () => {
    expect(questionCount([topic("a", [], 2), topic("b", [], 3), topic("c", [])])).toBe(5)
  })

  it("counts distinct materials affected by deleting topics", () => {
    const topics = [topic("a", [material("m1"), material("m2")]), topic("b", [material("m2")]), topic("c", [])]
    expect(linkedMaterialCount(topics)).toBe(2)
    expect(linkedMaterialCount([topic("c", [])])).toBe(0)
  })

  it("picks the merged topic name", () => {
    expect(mergedName("target", "A", "B", "x")).toBe("B")
    expect(mergedName("source", "A", "B", "x")).toBe("A")
    expect(mergedName("new", "A", "B", "  Baru ")).toBe("Baru")
    expect(mergedName("new", "A", "B", "  ")).toBe("")
  })
})
