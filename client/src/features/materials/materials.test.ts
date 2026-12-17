import { describe, expect, it } from "vitest"
import { formatFileSize, isProcessing, titleFromFilename, validateMaterialFile } from "@/features/materials/materials"

describe("validateMaterialFile", () => {
  it("requires a file", () => {
    expect(validateMaterialFile(null)).toBe("Pilih file materi.")
  })

  it("accepts supported formats regardless of case", () => {
    for (const name of ["a.pdf", "b.DOCX", "c.pptx", "d.txt"]) {
      expect(validateMaterialFile({ name, size: 10 })).toBeNull()
    }
  })

  it("explains how to convert legacy formats", () => {
    expect(validateMaterialFile({ name: "slide.ppt", size: 10 })).toContain("Simpan ulang sebagai .pptx/.docx")
    expect(validateMaterialFile({ name: "modul.DOC", size: 10 })).toContain(".ppt/.doc belum didukung")
  })

  it("rejects other formats, empty files, and large files", () => {
    expect(validateMaterialFile({ name: "gambar.png", size: 10 })).toBe(
      "Format file tidak didukung. Gunakan PDF, DOCX, PPTX, atau TXT.",
    )
    expect(validateMaterialFile({ name: "pdf", size: 10 })).toBe("Format file tidak didukung. Gunakan PDF, DOCX, PPTX, atau TXT.")
    expect(validateMaterialFile({ name: "a.pdf", size: 0 })).toBe("File kosong.")
    expect(validateMaterialFile({ name: "a.pdf", size: 2 * 1024 * 1024 + 1 }, 2)).toBe("Ukuran file melebihi batas 2 MB.")
    expect(validateMaterialFile({ name: "a.pdf", size: 2 * 1024 * 1024 }, 2)).toBeNull()
  })
})

describe("material helpers", () => {
  it("derives a title from the file name", () => {
    expect(titleFromFilename("02. PHP Dasar.pdf")).toBe("02. PHP Dasar")
    expect(titleFromFilename(".env")).toBe(".env")
  })

  it("formats file sizes", () => {
    expect(formatFileSize(500)).toBe("500 B")
    expect(formatFileSize(1536)).toBe("1,5 KB")
    expect(formatFileSize(3 * 1024 * 1024)).toBe("3,0 MB")
  })

  it("marks pending and extracting as processing", () => {
    expect(isProcessing("pending")).toBe(true)
    expect(isProcessing("extracting")).toBe(true)
    expect(isProcessing("ready")).toBe(false)
    expect(isProcessing("failed")).toBe(false)
  })
})
