import { describe, expect, it } from "vitest"
import { parseImportFile } from "@/features/admin/importFile"
import { COURSE_FIELDS, COURSE_TEMPLATE, previewCourseRows, previewUserRows, userFields, userReasonLabels } from "@/features/admin/importers"

describe("user import", () => {
  it("uses nip for lecturers and nrp/nim for students", () => {
    expect(parseImportFile(userFields("lecturer"), "a.csv", "nama,email,nip\nA,a@x.id,1").rows[0].number).toBe("1")
    expect(parseImportFile(userFields("student"), "a.csv", "nama,email,nim\nA,a@x.id,2").rows[0].number).toBe("2")
    expect(parseImportFile(userFields("lecturer"), "a.csv", "nama,email,nrp\nA,a@x.id,1").error).toBe(
      "Kolom wajib tidak ditemukan: nip.",
    )
    expect(userReasonLabels("lecturer").number_exists).toBe("NIP sudah terdaftar")
  })

  it("flags invalid, duplicate, and existing rows", () => {
    const rows = [
      { line: 2, name: "Ani", email: "Ani@X.id", number: "1" },
      { line: 3, name: "", email: "b@x.id", number: "2" },
      { line: 4, name: "C", email: "bukan", number: "3" },
      { line: 5, name: "D", email: "d@x.id", number: "" },
      { line: 6, name: "E", email: "ani@x.id", number: "6" },
      { line: 7, name: "F", email: "lama@x.id", number: "7" },
      { line: 8, name: "G", email: "g@x.id", number: "99" },
      { line: 9, name: "H", email: "h@x.id", number: "88" },
    ]
    const existing = [
      { email: "LAMA@x.id", nip: null, nrp: "99" },
      { email: "dosen@x.id", nip: "88", nrp: null },
    ]
    const previewed = previewUserRows("student", rows, existing)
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

  it("reads study program and department from the template", () => {
    const [row] = parseImportFile(COURSE_FIELDS, "a.csv", COURSE_TEMPLATE).rows
    expect([row.study_program, row.department]).toEqual(["D4 Teknik Informatika", "Teknik Informatika dan Komputer"])
  })
})
