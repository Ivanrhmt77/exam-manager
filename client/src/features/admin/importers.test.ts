import { describe, expect, it } from "vitest"
import { parseImportFile } from "@/features/admin/importFile"
import {
  CLASS_FIELDS,
  CLASS_TEMPLATE,
  COURSE_FIELDS,
  COURSE_TEMPLATE,
  isNewAssignment,
  previewClassRows,
  previewCourseRows,
  previewStudyProgramRows,
  STUDY_PROGRAM_FIELDS,
  STUDY_PROGRAM_TEMPLATE,
  previewUserRows,
  userFields,
  userReasonLabels,
} from "@/features/admin/importers"

describe("user import", () => {
  it("uses nip for lecturers and nrp/nim for students", () => {
    expect(parseImportFile(userFields("lecturer"), "a.csv", "nama,email,nip,departemen\nA,a@x.id,1,DTIK").rows[0]).toMatchObject({
      number: "1",
      unit: "DTIK",
    })
    expect(parseImportFile(userFields("student"), "a.csv", "nama,email,nim,prodi\nA,a@x.id,2,X").rows[0].number).toBe("2")
    expect(parseImportFile(userFields("lecturer"), "a.csv", "nama,email,nrp\nA,a@x.id,1").error).toBe(
      "Kolom wajib tidak ditemukan: nip, departemen.",
    )
    expect(userReasonLabels("lecturer").number_exists).toBe("NIP sudah terdaftar")
  })

  it("flags invalid, duplicate, and existing rows", () => {
    const rows = [
      { line: 2, name: "Ani", email: "Ani@X.id", number: "1", unit: "S.Tr. Teknik Informatika" },
      { line: 3, name: "", email: "b@x.id", number: "2", unit: "S.Tr. Teknik Informatika" },
      { line: 4, name: "C", email: "bukan", number: "3", unit: "S.Tr. Teknik Informatika" },
      { line: 5, name: "D", email: "d@x.id", number: "", unit: "S.Tr. Teknik Informatika" },
      { line: 6, name: "E", email: "ani@x.id", number: "6", unit: "S.Tr. Teknik Informatika" },
      { line: 7, name: "F", email: "lama@x.id", number: "7", unit: "S.Tr. Teknik Informatika" },
      { line: 8, name: "G", email: "g@x.id", number: "99", unit: "S.Tr. Teknik Informatika" },
      { line: 9, name: "H", email: "h@x.id", number: "88", unit: "S.Tr. Teknik Informatika" },
      { line: 10, name: "I", email: "i@x.id", number: "10", unit: " " },
      { line: 11, name: "J", email: "j@x.id", number: "11", unit: "D3 Teknik Komputer" },
    ]
    const existing = [
      { email: "LAMA@x.id", nip: null, nrp: "99" },
      { email: "dosen@x.id", nip: "88", nrp: null },
    ]
    const previewed = previewUserRows("student", rows, existing, ["s.tr.  teknik informatika"])
    expect(previewed[0].email).toBe("ani@x.id")
    expect(previewed.map((row) => row.reason)).toEqual([
      null,
      "missing_name",
      "invalid_email",
      "missing_number",
      "duplicate_in_file",
      "email_exists",
      "number_exists",
      null,
      "missing_study_program",
      "study_program_not_found",
    ])
  })
})

describe("course import", () => {
  it("normalizes category and Indonesian delivery types, then flags problems", () => {
    const csv = [
      "Kode;Nama MK;SKS;Kategori;Jenis;Deskripsi",
      "IF-1;Basis Data;3;mw;Praktikum;SQL",
      "IF-2;Jaringan;2;MPI;teori;",
      ";Tanpa Kode;2;MW;Teori;",
      "IF-3;;2;MW;Teori;",
      "IF-4;SKS;dua;MW;Teori;",
      "IF-5;Kategori;2;XX;Teori;",
      "IF-6;Jenis;2;MW;Seminar;",
      "IF-1;Ganda;2;MW;Teori;",
      "LAMA;Lama;2;MW;Teori;",
    ].join("\n")
    const parsed = parseImportFile(COURSE_FIELDS, "mk.csv", csv)
    const previewed = previewCourseRows(parsed.rows, ["LAMA"])
    expect(previewed.slice(0, 2).map(({ category, delivery_type, description }) => [category, delivery_type, description])).toEqual([
      ["MW", "practicum", "SQL"],
      ["MPI", "theoretical", ""],
    ])
    expect(previewed.map((row) => row.reason)).toEqual([
      null,
      null,
      "missing_code",
      "missing_name",
      "invalid_credits",
      "invalid_category",
      "invalid_delivery_type",
      "duplicate_in_file",
      "code_exists",
    ])
  })

  it("does not require a description column", () => {
    expect(parseImportFile(COURSE_FIELDS, "a.csv", "kode,nama,sks,kategori,jenis\nX,Y,2,MW,Teori").error).toBeNull()
  })

  it("parses the template", () => {
    expect(parseImportFile(COURSE_FIELDS, "a.csv", COURSE_TEMPLATE).rows).toHaveLength(1)
  })
})

describe("class import", () => {
  const lecturers = [
    { id: "a", role: "lecturer" as const, nip: "111", is_active: true },
    { id: "b", role: "lecturer" as const, nip: "222", is_active: false },
    { id: "c", role: "lecturer" as const, nip: "333", is_active: true },
  ]
  const brief = (id: string, nip: string) => ({ id, name: id, nip })
  const courses = [{ code: "FIS-101", lecturers: [brief("a", "111"), brief("b", "222")] }]

  it("marks lecturers without an assignment as new assignments", () => {
    expect(isNewAssignment({ course_code: "FIS-101", nip: "111" }, courses)).toBe(false)
    expect(isNewAssignment({ course_code: "FIS-101", nip: "333" }, courses)).toBe(true)
    expect(isNewAssignment({ course_code: "XX", nip: "333" }, courses)).toBe(false)
  })

  it("parses the template and normalizes term, day, and time", () => {
    const parsed = parseImportFile(CLASS_FIELDS, "kelas.csv", CLASS_TEMPLATE)
    expect(parsed.error).toBeNull()
    expect(parsed.rows).toHaveLength(2)
    const [row] = previewClassRows(
      [{ line: 2, course_code: " FIS-101 ", nip: "111", academic_year: "2026/2027", term: "Antara  Ganjil", schedule_day: "senin", schedule_start_time: "8.00", schedule_end_time: "10:30", room: " TC-301 " }],
      courses,
      lecturers,
    )
    expect(row).toMatchObject({ course_code: "FIS-101", academic_year: "2026", term: "odd_short", schedule_day: "Senin", schedule_start_time: "08:00", room: "TC-301", reason: null })
  })

  it("flags rows the server would skip", () => {
    const base = { course_code: "FIS-101", nip: "111", academic_year: "", term: "", schedule_day: "", schedule_start_time: "", schedule_end_time: "", room: "" }
    const rows = [
      { ...base, course_code: "" },
      { ...base, course_code: "X" },
      { ...base, nip: "" },
      { ...base, nip: "999" },
      { ...base, nip: "222" },
      { ...base, nip: "333" },
      { ...base, academic_year: "2026" },
      { ...base, academic_year: "26", term: "ganjil" },
      { ...base, academic_year: "2026", term: "pendek" },
      { ...base, schedule_day: "Minggu" },
      { ...base, schedule_start_time: "25:00" },
      { ...base, schedule_start_time: "10:00", schedule_end_time: "09:00" },
      base,
    ].map((row, index) => ({ ...row, line: index + 2 }))
    expect(previewClassRows(rows, courses, lecturers).map((row) => row.reason)).toEqual([
      "missing_course_code",
      "course_not_found",
      "missing_nip",
      "lecturer_not_found",
      "lecturer_inactive",
      null,
      "incomplete_period",
      "invalid_year",
      "invalid_term",
      "invalid_day",
      "invalid_time",
      "invalid_time_range",
      null,
    ])
  })
})

describe("study program import", () => {
  const departments = [{ code: "DTIK", name: "Departemen Teknik Informatika dan Komputer" }]

  it("parses the template", () => {
    const parsed = parseImportFile(STUDY_PROGRAM_FIELDS, "prodi.csv", STUDY_PROGRAM_TEMPLATE)
    expect(previewStudyProgramRows(parsed.rows, departments, []).map((row) => [row.level, row.reason])).toEqual([
      ["str", null],
      ["d3", null],
    ])
  })

  it("flags invalid rows", () => {
    const row = (line: number, department: string, level: string, name: string) => ({ line, department, level, name })
    const rows = previewStudyProgramRows(
      [
        row(2, "departemen teknik informatika dan komputer", "D4", " Teknik  Komputer "),
        row(3, "", "D3", "Tanpa Departemen"),
        row(4, "DTM", "D3", "Teknik Mesin"),
        row(5, "DTIK", "S1", "Jenjang Salah"),
        row(6, "DTIK", "LJ", ""),
        row(7, "dtik", "s.tr.", "teknik komputer"),
        row(8, "DTIK", "D3", "Teknik Informatika"),
      ],
      departments,
      ["D3 Teknik Informatika"],
    )
    expect(rows.map((item) => item.reason)).toEqual([
      null,
      "missing_department",
      "department_not_found",
      "invalid_level",
      "missing_name",
      "duplicate_in_file",
      "program_exists",
    ])
    expect([rows[0].level, rows[0].name]).toEqual(["str", "Teknik Komputer"])
  })
})
