import { describe, expect, it } from "vitest"
import {
  documentFilename,
  examClassGroups,
  examStatus,
  formFromExam,
  formToInput,
  formatSchedule,
  validateExamForm,
  wibIso,
  wibParts,
  type Exam,
  type ExamFormValues,
} from "@/features/exams/exams"
import type { ClassItem, Term } from "@/shared/academic"

const exam = (overrides: Partial<Exam> = {}): Exam => ({
  id: "e1",
  question_set: { id: "p1", title: "Paket" },
  title: "UTS Basis Data",
  exam_type: "uts",
  academic_year: 2026,
  term: "odd",
  nature: "closed",
  starts_at: "2026-10-12T01:00:00Z",
  ends_at: "2026-10-12T02:40:00Z",
  duration_minutes: 90,
  question_count: 0,
  total_points: "0",
  classes: [],
  created_at: "",
  updated_at: "",
  course: { id: "c1", code: "IF-101", name: "Basis Data", study_program: null, department: null },
  lecturer_name: "Dosen",
  instructions: null,
  questions: [],
  ...overrides,
})

const form = (overrides: Partial<ExamFormValues> = {}): ExamFormValues => ({
  title: "UTS",
  exam_type: "uts",
  period: "2026:odd",
  nature: "closed",
  date: "2026-10-12",
  start_time: "08:00",
  end_time: "09:40",
  duration_minutes: "90",
  instructions: "",
  class_ids: ["k1"],
  ...overrides,
})

describe("schedule in WIB", () => {
  it("converts between UTC and WIB", () => {
    expect(wibParts("2026-10-12T01:00:00Z")).toEqual({ date: "2026-10-12", time: "08:00" })
    expect(wibParts("2026-10-12T18:30:00Z")).toEqual({ date: "2026-10-13", time: "01:30" })
    expect(wibIso("2026-10-12", "08:00")).toBe("2026-10-12T08:00:00+07:00")
  })

  it("formats the exam schedule", () => {
    expect(formatSchedule(exam())).toBe("Senin, 12 Oktober 2026 · 08.00–09.40 WIB")
    expect(formatSchedule(exam({ starts_at: null, ends_at: null }))).toBe("Belum dijadwalkan")
  })
})


describe("exam form", () => {
  it("accepts a complete form and an unscheduled form", () => {
    expect(validateExamForm(form())).toEqual({})
    expect(validateExamForm(form({ date: "", start_time: "", end_time: "" }))).toEqual({})
  })

  it("rejects incomplete or inconsistent schedules", () => {
    expect(validateExamForm(form({ title: " " })).title).toBe("Judul wajib diisi.")
    expect(validateExamForm(form({ class_ids: [] })).class_ids).toBe("Pilih minimal satu kelas peserta.")
    expect(validateExamForm(form({ start_time: "" })).start_time).toBe("Isi jam mulai.")
    expect(validateExamForm(form({ end_time: "07:00" })).end_time).toBe("Jam selesai harus setelah jam mulai.")
    expect(validateExamForm(form({ duration_minutes: "120" })).duration_minutes).toBe("Durasi melebihi rentang jam ujian.")
    expect(validateExamForm(form({ duration_minutes: "0" })).duration_minutes).toBe("Durasi 1–600 menit.")
  })

  it("builds the API input and round-trips a saved exam", () => {
    expect(formToInput(form({ instructions: "  " }))).toEqual({
      title: "UTS",
      exam_type: "uts",
      academic_year: 2026,
      term: "odd",
      nature: "closed",
      starts_at: "2026-10-12T08:00:00+07:00",
      ends_at: "2026-10-12T09:40:00+07:00",
      duration_minutes: 90,
      instructions: null,
      class_ids: ["k1"],
    })
    expect(formToInput(form({ date: "" }))).toMatchObject({ starts_at: null, ends_at: null })
    expect(formFromExam(exam({ classes: [{ id: "k1", name: "3 D4 IT A" }] }))).toEqual(form({ title: "UTS Basis Data" }))
  })
})


const classItem = (id: string, academic_year: number, term: Term, status: ClassItem["status"], courseId = "c1") =>
  ({ id, name: id, academic_year, term, status, course: { id: courseId } }) as ClassItem

describe("examClassGroups", () => {
  it("lists active classes of the course grouped by period, keeping classes already assigned", () => {
    const classes = [
      classItem("even", 2026, "even", "upcoming"),
      classItem("old", 2025, "even", "completed"),
      classItem("kept", 2025, "even_short", "completed"),
      classItem("a", 2026, "odd", "active"),
      classItem("b", 2026, "odd", "active"),
      classItem("other", 2026, "odd", "active", "c2"),
    ]
    const groups = examClassGroups(classes, "c1", ["kept"])
    expect(groups.map((g) => [g.key, g.classes.map((c) => c.id)])).toEqual([
      ["2025:even_short", ["kept"]],
      ["2026:odd", ["a", "b"]],
    ])
  })
})


describe("examStatus", () => {
  it("derives the status from the schedule", () => {
    const schedule = { starts_at: "2026-10-12T01:00:00Z", ends_at: "2026-10-12T02:40:00Z" }
    expect(examStatus({ starts_at: null, ends_at: null }, new Date())).toBe("unscheduled")
    expect(examStatus(schedule, new Date("2026-10-12T00:59:00Z"))).toBe("scheduled")
    expect(examStatus(schedule, new Date("2026-10-12T01:00:00Z"))).toBe("ongoing")
    expect(examStatus(schedule, new Date("2026-10-12T02:40:00Z"))).toBe("finished")
  })
})


describe("documentFilename", () => {
  it("names documents after the exam type and course", () => {
    expect(documentFilename(exam({ exam_type: "uas" }), "key", "docx")).toBe("UAS - Basis Data - Kunci Jawaban.docx")
    expect(documentFilename(exam({ exam_type: "other", title: "Ujian Praktikum" }), "questions", "pdf")).toBe(
      "Ujian Praktikum - Basis Data.pdf",
    )
  })
})
