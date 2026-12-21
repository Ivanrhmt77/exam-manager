import { describe, expect, it } from "vitest"
import { validateClassForm, validateCourseForm, validateUserForm } from "@/features/admin/validation"

describe("validateUserForm", () => {
  it("requires every field and a valid email", () => {
    expect(validateUserForm({ name: " ", email: "a@", identifier: "", unit: "" }, "NRP", "Program studi")).toEqual({
      name: "Nama wajib diisi.",
      email: "Format email tidak valid.",
      identifier: "NRP wajib diisi.",
      unit: "Program studi wajib dipilih.",
    })
    expect(
      validateUserForm({ name: "Ani", email: "ani@pens.ac.id", identifier: "3123", unit: "p1" }, "NRP", "Program studi"),
    ).toEqual({})
  })
})

describe("validateCourseForm", () => {
  const valid = {
    code: "IF-101",
    name: "Basis Data",
    description: "",
    credits: "3",
    category: "MW",
    delivery_type: "theoretical",
    study_program: "",
    department: "",
  }

  it("accepts a complete course", () => {
    expect(validateCourseForm(valid)).toEqual({})
  })

  it("rejects invalid credits", () => {
    for (const credits of ["", "-1", "2.5", "30", "abc"]) {
      expect(validateCourseForm({ ...valid, credits }).credits).toBe("SKS berupa bilangan bulat 0–24.")
    }
  })
})

describe("validateClassForm", () => {
  const valid = {
    course_id: "c",
    lecturer_id: "l",
    academic_year: "2026",
    term: "odd",
    schedule_day: "",
    schedule_start_time: "",
    schedule_end_time: "",
    room: "",
  }

  it("requires course and lecturer only when creating", () => {
    const missing = { ...valid, course_id: "", lecturer_id: "" }
    expect(Object.keys(validateClassForm(missing, true))).toEqual(["course_id", "lecturer_id"])
    expect(validateClassForm(missing, false)).toEqual({})
  })

  it("checks the schedule order", () => {
    expect(
      validateClassForm({ ...valid, schedule_start_time: "10:00", schedule_end_time: "09:00" }, true).schedule_end_time,
    ).toBe("Jam selesai harus setelah jam mulai.")
  })
})
