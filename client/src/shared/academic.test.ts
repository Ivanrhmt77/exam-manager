import { describe, expect, it } from "vitest"
import { classLetter, formatDate, formatPeriod, formatSchedule, nextClassIndex, parseNrpList, periodOptions } from "@/shared/academic"

describe("classLetter", () => {
  it("matches the backend labels", () => {
    expect([0, 1, 25, 26, 27, 51, 52].map(classLetter)).toEqual(["A", "B", "Z", "AA", "AB", "AZ", "BA"])
  })
})

describe("formatting", () => {
  it("formats academic periods", () => {
    expect(formatPeriod(2026, "odd")).toBe("2026/2027 Ganjil")
    expect(formatPeriod(2025, "even_short")).toBe("2025/2026 Antara Genap")
  })

  it("formats ISO dates without timezone shifts", () => {
    expect(formatDate("2027-01-01")).toBe("1 Januari 2027")
    expect(formatDate("2026-12-24")).toBe("24 Desember 2026")
  })

  it("formats schedules", () => {
    expect(
      formatSchedule({ schedule_day: "Senin", schedule_start_time: "08:00:00", schedule_end_time: "09:40:00" }),
    ).toBe("Senin, 08:00–09:40")
    expect(formatSchedule({ schedule_day: null, schedule_start_time: null, schedule_end_time: null })).toBe(
      "Belum dijadwalkan",
    )
    expect(formatSchedule({ schedule_day: "Rabu", schedule_start_time: null, schedule_end_time: null })).toBe("Rabu")
  })
})

describe("parseNrpList", () => {
  it("splits on whitespace, commas, and semicolons and removes duplicates", () => {
    expect(parseNrpList(" 3123600001\n3123600002, 3123600001;3123600003 \n\n")).toEqual([
      "3123600001",
      "3123600002",
      "3123600003",
    ])
    expect(parseNrpList("  \n ")).toEqual([])
  })
})

describe("periodOptions", () => {
  it("lists unique periods, newest first", () => {
    const options = periodOptions([
      { academic_year: 2025, term: "even" },
      { academic_year: 2026, term: "odd" },
      { academic_year: 2025, term: "odd" },
      { academic_year: 2026, term: "odd" },
    ])
    expect(options.map((option) => option.value)).toEqual(["2026:odd", "2025:odd", "2025:even"])
    expect(options[0].label).toBe("2026/2027 Ganjil")
  })
})

describe("nextClassIndex", () => {
  const item = (course: string, lecturer: string, class_index: number, academic_year = 2026, term: "odd" | "even" = "even") => ({
    course: { id: course, code: "", name: "" },
    lecturer: { id: lecturer, name: "", nip: null },
    academic_year,
    term,
    class_index,
  })
  const target = { courseId: "c1", lecturerId: "l1", academicYear: 2026, term: "even" as const }

  it("starts at A and fills the smallest free letter for the same lecturer, course, and period", () => {
    expect(nextClassIndex([], target)).toBe(0)
    expect(nextClassIndex([item("c1", "l1", 0)], target)).toBe(1)
    expect(nextClassIndex([item("c1", "l1", 1)], target)).toBe(0)
    expect(nextClassIndex([item("c1", "l2", 0), item("c2", "l1", 0), item("c1", "l1", 0, 2027), item("c1", "l1", 0, 2026, "odd")], target)).toBe(0)
  })
})
