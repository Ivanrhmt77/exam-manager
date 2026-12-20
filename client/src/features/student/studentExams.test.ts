import { describe, expect, it } from "vitest"
import {
  examPhase,
  formatRemaining,
  isAnswered,
  remainingMs,
  sortByPhase,
  studentAction,
  type StudentExam,
} from "@/features/student/studentExams"

const exam = (overrides: Partial<StudentExam> = {}): StudentExam => ({
  id: "e1",
  title: "UTS",
  exam_type: "uts",
  nature: "closed",
  course: { id: "c1", code: "IF-101", name: "Basis Data", study_program: null, department: null },
  lecturer_name: "Dosen",
  class_names: ["3 D4 IT A"],
  starts_at: "2026-10-12T01:00:00Z",
  ends_at: "2026-10-12T03:00:00Z",
  duration_minutes: 90,
  question_count: 4,
  total_points: "100.00",
  results_published: false,
  show_answer_key: false,
  answer_key_available: false,
  attempt: { state: "not_started", started_at: null, deadline_at: null, submitted_at: null, score: null },
  ...overrides,
})

const before = new Date("2026-10-12T00:00:00Z")
const during = new Date("2026-10-12T02:00:00Z")
const after = new Date("2026-10-12T04:00:00Z")

describe("examPhase", () => {
  it("follows the exam window", () => {
    expect(examPhase(exam(), before)).toBe("upcoming")
    expect(examPhase(exam(), during)).toBe("open")
    expect(examPhase(exam(), after)).toBe("closed")
  })
})

describe("studentAction", () => {
  const attempt = (state: StudentExam["attempt"]["state"]) => ({ ...exam().attempt, state })

  it("derives what the student can do", () => {
    expect(studentAction(exam(), before)).toBe("upcoming")
    expect(studentAction(exam(), during)).toBe("start")
    expect(studentAction(exam(), after)).toBe("missed")
    expect(studentAction(exam({ attempt: attempt("in_progress") }), during)).toBe("resume")
    expect(studentAction(exam({ attempt: attempt("in_progress") }), after)).toBe("waiting")
    expect(studentAction(exam({ attempt: attempt("submitted") }), during)).toBe("waiting")
    expect(studentAction(exam({ attempt: attempt("submitted"), results_published: true }), after)).toBe("result")
  })
})

describe("exam room helpers", () => {
  it("counts remaining time with the server clock offset", () => {
    const now = new Date("2026-10-12T01:00:00Z").getTime()
    expect(remainingMs("2026-10-12T01:10:00Z", 0, now)).toBe(600_000)
    expect(remainingMs("2026-10-12T01:10:00Z", 60_000, now)).toBe(540_000)
    expect(remainingMs("2026-10-12T00:59:00Z", 0, now)).toBe(0)
    expect(formatRemaining(65_000)).toBe("01:05")
    expect(formatRemaining(3_723_000)).toBe("1:02:03")
    expect(formatRemaining(400)).toBe("00:01")
  })

  it("treats blank text as unanswered", () => {
    expect(isAnswered({ selected_position: 2, answer_text: null })).toBe(true)
    expect(isAnswered({ selected_position: null, answer_text: "  " })).toBe(false)
    expect(isAnswered({ selected_position: null, answer_text: "false" })).toBe(true)
  })

  it("sorts open exams first, then upcoming, then the latest closed", () => {
    const closedOld = exam({ id: "old", starts_at: "2026-09-01T01:00:00Z", ends_at: "2026-09-01T02:00:00Z" })
    const closedNew = exam({ id: "new", starts_at: "2026-10-01T01:00:00Z", ends_at: "2026-10-01T02:00:00Z" })
    const upcoming = exam({ id: "up", starts_at: "2026-10-20T01:00:00Z", ends_at: "2026-10-20T02:00:00Z" })
    expect(sortByPhase([closedOld, upcoming, closedNew, exam()], during).map((e) => e.id)).toEqual(["e1", "up", "new", "old"])
  })
})
