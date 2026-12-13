import { describe, expect, it } from "vitest"
import { matchesQuery, pageCount, paginate } from "@/lib/pagination"

describe("paginate", () => {
  const items = Array.from({ length: 23 }, (_, index) => index)

  it("slices the requested page", () => {
    expect(paginate(items, 2, 10)).toEqual({ page: 2, pages: 3, items: items.slice(10, 20), start: 10 })
  })

  it("clamps out-of-range pages", () => {
    expect(paginate(items, 9, 10).page).toBe(3)
    expect(paginate(items, 0, 10).page).toBe(1)
    expect(paginate([], 4, 10)).toEqual({ page: 1, pages: 1, items: [], start: 0 })
  })

  it("counts pages", () => {
    expect(pageCount(0)).toBe(1)
    expect(pageCount(20, 10)).toBe(2)
    expect(pageCount(21, 10)).toBe(3)
  })
})

describe("matchesQuery", () => {
  it("matches any value case-insensitively", () => {
    expect(matchesQuery("  BUDI ", "Budi Santoso", null)).toBe(true)
    expect(matchesQuery("3123", "Ani", "312360001")).toBe(true)
    expect(matchesQuery("xyz", "Ani", undefined)).toBe(false)
    expect(matchesQuery("", "Ani")).toBe(true)
  })
})
