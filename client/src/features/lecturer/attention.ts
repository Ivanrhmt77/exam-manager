import { ClipboardCheck, FileWarning, Loader2, Sparkles } from "lucide-react"
import type { AttentionItem } from "@/shared/AttentionList"
import type { LecturerSummary } from "@/features/lecturer/api"
import { formatDateTime } from "@/features/materials/materials"

export function lecturerAttention(summary: LecturerSummary, courseId?: string): AttentionItem[] {
  const items: AttentionItem[] = []
  const coursePrefix = (code: string) => (courseId ? "" : `${code} · `)
  for (const exam of summary.review_exams) {
    items.push({
      key: `exam-${exam.id}`,
      icon: ClipboardCheck,
      title: `${exam.pending} jawaban esai perlu dinilai`,
      detail: `${coursePrefix(exam.course.code)}${exam.title}`,
      to: `/courses/${exam.course.id}/exams/${exam.id}`,
    })
  }
  for (const generation of summary.review_generations) {
    items.push({
      key: `generation-${generation.id}`,
      icon: Sparkles,
      tone: "primary",
      title: `${generation.pending} soal AI belum di-review`,
      detail: `${coursePrefix(generation.course.code)}${generation.material_title ?? "Materi dihapus"} · ${formatDateTime(generation.created_at)}`,
      to: `/courses/${generation.course.id}/generations/${generation.id}`,
    })
  }
  const moreGenerations = summary.generations.to_review - summary.review_generations.length
  if (moreGenerations > 0)
    items.push({
      key: "generation-more",
      icon: Sparkles,
      tone: "primary",
      title: `${moreGenerations} generasi lain belum selesai di-review`,
      to: courseId ? `/courses/${courseId}/generations` : undefined,
    })
  if (summary.materials.failed > 0)
    items.push({
      key: "materials-failed",
      icon: FileWarning,
      tone: "danger",
      title: `${summary.materials.failed} materi gagal diproses`,
      detail: "Buka materi lalu tekan Proses ulang.",
      to: courseId ? `/courses/${courseId}/materials` : undefined,
    })
  if (summary.materials.processing > 0)
    items.push({
      key: "materials-processing",
      icon: Loader2,
      tone: "neutral",
      title: `${summary.materials.processing} materi sedang diproses`,
      to: courseId ? `/courses/${courseId}/materials` : undefined,
    })
  if (summary.generations.running > 0)
    items.push({
      key: "generations-running",
      icon: Loader2,
      tone: "neutral",
      title: `${summary.generations.running} generasi soal sedang berjalan`,
      to: courseId ? `/courses/${courseId}/generations` : undefined,
    })
  return items
}
