import { describe, expect, it } from "vitest"
import { chunk, parseCsv, parseImportFile, type FieldSpec } from "@/features/admin/importFile"

const FIELDS: FieldSpec<"name" | "email" | "note">[] = [
  { key: "name", aliases: ["nama", "name"], required: true },
  { key: "email", aliases: ["email", "e-mail"], required: true },
  { key: "note", aliases: ["catatan"], required: false },
]

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF, BOM, and blank lines", () => {
    const records = parseCsv('﻿nama,email\r\n"Ani, S.Kom","a@x.id"\r\n\r\n"Budi ""B""",b@x.id')
    expect(records).toEqual([
      { line: 1, cells: ["nama", "email"] },
      { line: 2, cells: ["Ani, S.Kom", "a@x.id"] },
      { line: 4, cells: ['Budi "B"', "b@x.id"] },
    ])
  })

  it("detects semicolon delimiters from Excel exports", () => {
    expect(parseCsv("nama;email;nrp\nAni;a@x.id;1")[1].cells).toEqual(["Ani", "a@x.id", "1"])
  })
})

describe("parseImportFile", () => {
  it("maps CSV header aliases, ignores extra columns, and fills optional fields", () => {
    const result = parseImportFile(FIELDS, "data.csv", "No,Nama,E-mail\n1, Ani ,ani@x.id\n")
    expect(result).toEqual({ rows: [{ line: 2, name: "Ani", email: "ani@x.id", note: "" }], error: null })
  })

  it("reports missing required columns and empty files", () => {
    expect(parseImportFile(FIELDS, "a.csv", "nama,catatan\nAni,x").error).toBe("Kolom wajib tidak ditemukan: email.")
    expect(parseImportFile(FIELDS, "a.csv", "nama,email\n").error).toBe("File tidak berisi data.")
    expect(parseImportFile(FIELDS, "a.csv", "").error).toBe("File kosong.")
  })

  it("accepts a JSON array or an object holding one array", () => {
    const expected = [{ line: 1, name: "Ani", email: "a@x.id", note: "" }]
    expect(parseImportFile(FIELDS, "a.json", '[{"nama":"Ani","email":"a@x.id"}]').rows).toEqual(expected)
    expect(parseImportFile(FIELDS, "a.JSON", '{"students":[{"name":"Ani","email":"a@x.id"}]}').rows).toEqual(expected)
  })

  it("rejects invalid JSON and unsupported files", () => {
    expect(parseImportFile(FIELDS, "a.json", "{").error).toBe("File JSON tidak valid.")
    expect(parseImportFile(FIELDS, "a.json", '{"a":1}').error).toContain("daftar data")
    expect(parseImportFile(FIELDS, "a.json", "[1,2]").error).toContain("daftar data")
    expect(parseImportFile(FIELDS, "a.xlsx", "").error).toBe("Format file tidak didukung. Gunakan .csv atau .json.")
  })
})

describe("chunk", () => {
  it("splits into batches", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunk([], 2)).toEqual([])
  })
})
