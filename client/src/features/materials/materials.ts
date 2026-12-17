import { useEffect } from "react"

export type MaterialStatus = "pending" | "extracting" | "ready" | "failed"
export type FileType = "pdf" | "docx" | "pptx" | "txt"

export type Material = {
  id: string
  course_id: string
  title: string
  description: string | null
  original_filename: string
  file_type: FileType
  file_size_bytes: number
  status: MaterialStatus
  error_message: string | null
  processed_at: string | null
  created_at: string
  updated_at: string
}

export const MAX_UPLOAD_MB = 20
export const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".pptx", ".txt"]
export const POLL_INTERVAL_MS = 3000

export const STATUS_LABELS: Record<MaterialStatus, string> = {
  pending: "Menunggu",
  extracting: "Ekstraksi",
  ready: "Siap",
  failed: "Gagal",
}

export const STATUS_TONES = {
  pending: "neutral",
  extracting: "primary",
  ready: "success",
  failed: "danger",
} as const satisfies Record<MaterialStatus, string>

export function isProcessing(status: MaterialStatus) {
  return status === "pending" || status === "extracting"
}

function extension(name: string) {
  const dot = name.lastIndexOf(".")
  return dot > 0 ? name.slice(dot).toLowerCase() : ""
}

export function validateMaterialFile(file: { name: string; size: number } | null, maxMb = MAX_UPLOAD_MB) {
  if (!file) return "Pilih file materi."
  const ext = extension(file.name)
  if (ext === ".ppt" || ext === ".doc") {
    return "Format .ppt/.doc belum didukung. Simpan ulang sebagai .pptx/.docx (File → Save As) lalu unggah kembali."
  }
  if (!ACCEPTED_EXTENSIONS.includes(ext)) return "Format file tidak didukung. Gunakan PDF, DOCX, PPTX, atau TXT."
  if (file.size === 0) return "File kosong."
  if (file.size > maxMb * 1024 * 1024) return `Ukuran file melebihi batas ${maxMb} MB.`
  return null
}

export function titleFromFilename(name: string) {
  const dot = name.lastIndexOf(".")
  return (dot > 0 ? name.slice(0, dot) : name).trim()
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`
}

const DATE_TIME = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" })

export function formatDateTime(iso: string) {
  return DATE_TIME.format(new Date(iso))
}

export function usePolling(active: boolean, reload: () => void) {
  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(reload, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [active, reload])
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
