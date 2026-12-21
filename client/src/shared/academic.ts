import { api } from "@/lib/api"
import type { User } from "@/lib/auth"

export type CourseCategory = "MW" | "MPP" | "MPI" | "MPK" | "MBKM"
export type DeliveryType = "theoretical" | "practicum" | "workshop"
export type Term = "odd" | "even" | "odd_short" | "even_short"
export type ClassStatus = "active" | "completed" | "upcoming"

export type StudyProgramLevel = "d3" | "str" | "lj"
export type DepartmentBrief = { id: string; code: string; name: string }
export type StudyProgramBrief = {
  id: string
  level: StudyProgramLevel
  name: string
  label: string
  department: DepartmentBrief
}
export type Department = DepartmentBrief & { study_program_count: number }
export type StudyProgram = StudyProgramBrief & { student_count: number }

export const LEVEL_LABELS: Record<StudyProgramLevel, string> = { d3: "D3", str: "S.Tr.", lj: "LJ" }

export function normalizeLabel(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ")
}

export type LecturerBrief = { id: string; name: string; nip: string | null }
export type CourseBrief = { id: string; code: string; name: string }

export type Course = CourseBrief & {
  description: string | null
  credits: number
  category: CourseCategory
  delivery_type: DeliveryType
  lecturers: LecturerBrief[]
}

export type MyCourse = Course & { active_class_count: number }

export type CurrentPeriod = {
  academic_year: number
  term: Term
  start_date: string
  next_academic_year: number
  next_term: Term
  next_start_date: string
}

export type YearPeriod = {
  term: Term
  start_date: string
  default_start_date: string
  custom: boolean
  current: boolean
}

export type AcademicYearCalendar = {
  academic_year: number
  current_academic_year: number
  earliest_start: string
  next_year_start: string
  periods: YearPeriod[]
}

export const PERIOD_CHANGED_EVENT = "academic-period-changed"

export const fetchCurrentPeriod = () => api.get<CurrentPeriod>("/academic-period").then((r) => r.data)

export type ClassItem = {
  id: string
  user_course_id: string
  class_index: number
  name: string
  academic_year: number
  term: Term
  status: ClassStatus
  schedule_day: string | null
  schedule_start_time: string | null
  schedule_end_time: string | null
  room: string | null
  study_programs: StudyProgramBrief[]
  course: CourseBrief
  lecturer: LecturerBrief
  student_count: number
}

export type ClassStudent = { id: string; user: User; created_at: string }

export const CATEGORY_LABELS: Record<CourseCategory, string> = {
  MW: "MW (Mata Kuliah Wajib)",
  MPP: "MPP (Pengembangan Personal)",
  MPI: "MPI (Penciri Institusi)",
  MPK: "MPK (Pengembangan Kepribadian)",
  MBKM: "MBKM",
}

export const DELIVERY_LABELS: Record<DeliveryType, string> = {
  theoretical: "Teori",
  practicum: "Praktikum",
  workshop: "Workshop",
}

export const TERM_LABELS: Record<Term, string> = {
  odd: "Ganjil",
  even: "Genap",
  odd_short: "Antara Ganjil",
  even_short: "Antara Genap",
}

export const CLASS_STATUS_LABELS: Record<ClassStatus, string> = {
  active: "Aktif",
  upcoming: "Mendatang",
  completed: "Selesai",
}

export const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"]

export function toOptions<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))
}

export function classLetter(index: number) {
  let label = ""
  let n = index + 1
  while (n > 0) {
    const rem = (n - 1) % 26
    label = String.fromCharCode(65 + rem) + label
    n = Math.floor((n - 1) / 26)
  }
  return label
}

export function formatAcademicYear(year: number) {
  return `${year}/${year + 1}`
}

export function formatDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number)
  return new Date(year, month - 1, day).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
}

export function formatPeriod(year: number, term: Term) {
  return `${formatAcademicYear(year)} ${TERM_LABELS[term]}`
}

function formatTime(value: string | null) {
  return value ? value.slice(0, 5) : null
}

export function formatSchedule(item: Pick<ClassItem, "schedule_day" | "schedule_start_time" | "schedule_end_time">) {
  const start = formatTime(item.schedule_start_time)
  const end = formatTime(item.schedule_end_time)
  const time = start && end ? `${start}–${end}` : start ?? end
  const parts = [item.schedule_day, time].filter(Boolean)
  return parts.length > 0 ? parts.join(", ") : "Belum dijadwalkan"
}

export function programLabels(item: Pick<ClassItem, "study_programs">) {
  return item.study_programs.map((program) => program.label).join(", ")
}

export function parseNrpList(text: string) {
  return Array.from(new Set(text.split(/[\s,;]+/).map((value) => value.trim()).filter(Boolean)))
}

export const TERM_ORDER = Object.keys(TERM_LABELS) as Term[]

export function periodOptions(classes: Pick<ClassItem, "academic_year" | "term">[]) {
  const unique = new Map<string, { year: number; term: Term }>()
  for (const item of classes) unique.set(`${item.academic_year}:${item.term}`, { year: item.academic_year, term: item.term })
  return Array.from(unique.entries())
    .sort(([, a], [, b]) => b.year - a.year || TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term))
    .map(([value, { year, term }]) => ({ value, label: formatPeriod(year, term) }))
}

export function nextClassIndex(
  classes: Pick<ClassItem, "course" | "lecturer" | "academic_year" | "term" | "class_index">[],
  target: { courseId: string; lecturerId: string; academicYear: number; term: Term },
) {
  const used = new Set(
    classes
      .filter(
        (item) =>
          item.course.id === target.courseId &&
          item.lecturer.id === target.lecturerId &&
          item.academic_year === target.academicYear &&
          item.term === target.term,
      )
      .map((item) => item.class_index),
  )
  let index = 0
  while (used.has(index)) index++
  return index
}
