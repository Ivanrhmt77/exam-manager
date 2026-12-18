import { useEffect } from "react"

export type MaterialStatus = "pending" | "extracting" | "segmenting" | "chunking" | "ready" | "failed"
export type FileType = "pdf" | "docx" | "pptx" | "txt"
export type SegmentationMode = "numbering" | "overview" | "full_llm" | "manual"

export type Material = {
  id: string
  course_id: string
  title: string
  description: string | null
  original_filename: string
  file_type: FileType
  file_size_bytes: number
  status: MaterialStatus
  segmentation_mode: SegmentationMode | null
  manual_topics: string[] | null
  error_message: string | null
  warning: string | null
  processed_at: string | null
  created_at: string
  updated_at: string
}

export type Chunk = {
  id: string
  position: number
  content: string
  token_count: number
  page_number: number | null
}

export type MaterialTopic = {
  id: string
  position: number
  topic: { id: string; name: string }
  start_page: number | null
  end_page: number | null
  chunks: Chunk[]
}

export const MAX_UPLOAD_MB = 20
export const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".pptx", ".txt"]
export const POLL_INTERVAL_MS = 3000

export const STATUS_LABELS: Record<MaterialStatus, string> = {
  pending: "Menunggu",
  extracting: "Ekstraksi",
  segmenting: "Pembagian topik",
  chunking: "Chunking",
  ready: "Siap",
  failed: "Gagal",
}

export const STATUS_TONES = {
  pending: "neutral",
  extracting: "primary",
  segmenting: "primary",
  chunking: "primary",
  ready: "success",
  failed: "danger",
} as const satisfies Record<MaterialStatus, string>

export const SEGMENTATION_MODE_LABELS: Record<SegmentationMode, string> = {
  numbering: "Otomatis (penomoran judul)",
  overview: "Otomatis (daftar isi materi)",
  full_llm: "Otomatis (analisis AI)",
  manual: "Manual (daftar topik dosen)",
}

const PROCESSING_STATUSES: MaterialStatus[] = ["pending", "extracting", "segmenting", "chunking"]

export function isProcessing(status: MaterialStatus) {
  return PROCESSING_STATUSES.includes(status)
}

export const TOPIC_NAME_MAX = 255

export function validateTopicNames(names: string[]) {
  const errors = names.map(() => null as string | null)
  const seen = new Map<string, number>()
  names.forEach((name, index) => {
    const value = name.trim()
    if (!value) {
      errors[index] = "Nama topik wajib diisi."
      return
    }
    if (value.length > TOPIC_NAME_MAX) {
      errors[index] = `Nama topik maksimal ${TOPIC_NAME_MAX} karakter.`
      return
    }
    const key = value.toLowerCase()
    if (seen.has(key)) {
      errors[index] = `Nama topik sama dengan baris ${(seen.get(key) ?? 0) + 1}.`
      return
    }
    seen.set(key, index)
  })
  return errors
}

export function pageRange(start: number | null, end: number | null) {
  if (start === null || end === null) return null
  return start === end ? `hlm. ${start}` : `hlm. ${start}–${end}`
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

export function currentTopicNames(parts: MaterialTopic[], fallback: string[] | null) {
  const names: string[] = []
  for (const part of parts) {
    const name = part.topic.name
    if (!names.some((other) => other.toLowerCase() === name.toLowerCase())) names.push(name)
  }
  return names.length > 0 ? names : (fallback ?? [])
}
