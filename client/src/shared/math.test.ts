import { describe, expect, it } from "vitest"
import { mathParts } from "@/shared/math"

const parts = (text: string) => mathParts(text).map(({ text, kind }) => [text, kind])

describe("mathParts", () => {
  it("turns powers and indices into superscript and subscript", () => {
    expect(parts("10^2 m")).toEqual([["10", "text"], ["2", "sup"], [" m", "text"]])
    expect(parts("x^{n+1} + v_0")).toEqual([["x", "text"], ["n+1", "sup"], [" + v", "text"], ["0", "sub"]])
    expect(parts("1,6 × 10^-19 C")).toEqual([["1,6 × 10", "text"], ["-19", "sup"], [" C", "text"]])
    expect(parts("v_{maks}.")).toEqual([["v", "text"], ["maks", "sub"], [".", "text"]])
    expect(parts("(a+b)^2")).toEqual([["(a+b)", "text"], ["2", "sup"]])
  })

  it("leaves identifiers and plain text alone", () => {
    expect(parts("nama_tabel a ^ b")).toEqual([["nama_tabel a ^ b", "text"]])
    expect(parts("")).toEqual([])
  })
})
