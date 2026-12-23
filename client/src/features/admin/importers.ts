import type { User } from "@/lib/auth"
import { LIMITS } from "@/lib/limits"
import {
  DAYS,
  LEVEL_LABELS,
  normalizeLabel,
  type Course,
  type CourseCategory,
  type DeliveryType,
  type Department,
  type StudyProgramLevel,
  type Term,
} from "@/shared/academic"
import type { FieldSpec } from "@/features/admin/importFile"
import type { ManagedRole } from "@/features/admin/api"

export type UserImportRow = { line: number; name: string; email: string; number: string; unit: string }

export type CourseImportRow = {
  line: number
  code: string
  name: string
  description: string
  credits: string
  category: string
  delivery_type: string
}

export type StudyProgramImportRow = { line: number; department: string; level: string; name: string }

export type ClassImportRow = {
  line: number
  course_code: string
  nip: string
  academic_year: string
  term: string
  schedule_day: string
  schedule_start_time: string
  schedule_end_time: string
  room: string
}

export type Previewed<R> = R & { reason: string | null }

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const NUMBER_LABEL: Record<ManagedRole, string> = { lecturer: "NIP", student: "NRP" }

export const UNIT_LABEL: Record<ManagedRole, string> = { lecturer: "Departemen", student: "Program studi" }

const STUDY_PROGRAM_ALIASES = ["prodi", "program studi", "program_studi", "study_program", "study program"]

export function userFields(role: ManagedRole): FieldSpec<keyof Omit<UserImportRow, "line">>[] {
  return [
    { key: "name", aliases: ["nama", "name", "nama lengkap", "nama_lengkap", "full name"], required: true },
    { key: "email", aliases: ["email", "e-mail", "surel"], required: true },
    { key: "number", aliases: role === "lecturer" ? ["nip"] : ["nrp", "nim"], required: true },
    {
      key: "unit",
      aliases: role === "lecturer" ? ["departemen", "department", "dept", "jurusan"] : STUDY_PROGRAM_ALIASES,
      required: true,
    },
  ]
}

export function userReasonLabels(role: ManagedRole): Record<string, string> {
  const number = NUMBER_LABEL[role]
  return {
    missing_name: "Nama kosong",
    invalid_email: "Email kosong atau tidak valid",
    missing_number: `${number} kosong`,
    too_long: `Teks terlalu panjang (nama maks. ${LIMITS.personName}, ${number} maks. ${LIMITS.identifier} karakter)`,
    duplicate_in_file: `Email/${number} ganda di file`,
    email_exists: "Email sudah terdaftar",
    number_exists: `${number} sudah terdaftar`,
    missing_department: "Departemen kosong",
    department_not_found: "Departemen tidak ditemukan (isi kode atau nama departemen)",
    missing_study_program: "Program studi kosong",
    study_program_not_found: "Program studi tidak ditemukan (misalnya S.Tr. Teknik Informatika)",
  }
}

export const USER_TEMPLATES: Record<ManagedRole, string> = {
  lecturer: "nama,email,nip,departemen\nBudi Santoso,budi.santoso@pens.ac.id,198001012010011001,DTIK\n",
  student: "nama,email,nrp,prodi\nAni Lestari,ani.lestari@student.pens.ac.id,3123600001,S.Tr. Teknik Informatika\n",
}

export function previewUserRows(
  role: ManagedRole,
  rows: UserImportRow[],
  existing: Pick<User, "email" | "nip" | "nrp">[],
  units: string[],
): Previewed<UserImportRow>[] {
  const knownUnits = new Set(units.map(normalizeLabel))
  const lecturer = role === "lecturer"
  const emails = new Set(existing.map((user) => user.email.toLowerCase()))
  const numbers = new Set(existing.map((user) => (role === "lecturer" ? user.nip : user.nrp)).filter(Boolean))
  const seenEmails = new Set<string>()
  const seenNumbers = new Set<string>()
  return rows.map((row) => {
    const email = row.email.toLowerCase()
    let reason: string | null = null
    if (!row.name) reason = "missing_name"
    else if (!EMAIL_PATTERN.test(email)) reason = "invalid_email"
    else if (!row.number) reason = "missing_number"
    else if (row.name.length > LIMITS.personName || row.number.length > LIMITS.identifier) reason = "too_long"
    else if (!row.unit.trim()) reason = lecturer ? "missing_department" : "missing_study_program"
    else if (!knownUnits.has(normalizeLabel(row.unit)))
      reason = lecturer ? "department_not_found" : "study_program_not_found"
    else if (seenEmails.has(email) || seenNumbers.has(row.number)) reason = "duplicate_in_file"
    else if (emails.has(email)) reason = "email_exists"
    else if (numbers.has(row.number)) reason = "number_exists"
    if (email) seenEmails.add(email)
    if (row.number) seenNumbers.add(row.number)
    return { ...row, email, reason }
  })
}

export const COURSE_FIELDS: FieldSpec<keyof Omit<CourseImportRow, "line">>[] = [
  { key: "code", aliases: ["kode", "code", "kode mk", "kode_mk"], required: true },
  { key: "name", aliases: ["nama", "name", "nama mk", "nama_mk", "mata kuliah", "nama mata kuliah"], required: true },
  { key: "description", aliases: ["deskripsi", "description", "keterangan"], required: false },
  { key: "credits", aliases: ["sks", "credits", "kredit"], required: true },
  { key: "category", aliases: ["kategori", "category"], required: true },
  {
    key: "delivery_type",
    aliases: ["jenis", "delivery_type", "delivery type", "jenis perkuliahan", "tipe"],
    required: true,
  },
]

export const COURSE_REASON_LABELS: Record<string, string> = {
  missing_code: "Kode kosong",
  missing_name: "Nama kosong",
  too_long: `Teks terlalu panjang (kode maks. ${LIMITS.code}, nama maks. ${LIMITS.name}, deskripsi maks. ${LIMITS.description} karakter)`,
  invalid_credits: "SKS harus angka 0–99",
  invalid_category: "Kategori tidak dikenal (MW, MPP, MPI, MPK, MBKM)",
  invalid_delivery_type: "Jenis tidak dikenal (Teori, Praktikum, Workshop)",
  duplicate_in_file: "Kode ganda di file",
  code_exists: "Kode sudah terdaftar",
}

export const COURSE_TEMPLATE =
  "kode,nama,sks,kategori,jenis,deskripsi\nIF-201,Basis Data,3,MW,Teori,Perancangan dan kueri basis data relasional\n"

const CATEGORIES: CourseCategory[] = ["MW", "MPP", "MPI", "MPK", "MBKM"]

const DELIVERY_ALIASES: Record<string, DeliveryType> = {
  teori: "theoretical",
  theory: "theoretical",
  theoretical: "theoretical",
  praktikum: "practicum",
  practicum: "practicum",
  workshop: "workshop",
  lokakarya: "workshop",
}

function normalizeCourseRow(row: CourseImportRow): CourseImportRow {
  const deliveryKey = row.delivery_type.trim().toLowerCase()
  return {
    ...row,
    category: row.category.trim().toUpperCase(),
    delivery_type: DELIVERY_ALIASES[deliveryKey] ?? deliveryKey,
  }
}

export function previewCourseRows(rows: CourseImportRow[], existingCodes: string[]): Previewed<CourseImportRow>[] {
  const taken = new Set(existingCodes)
  const seen = new Set<string>()
  return rows.map((raw) => {
    const row = normalizeCourseRow(raw)
    let reason: string | null = null
    if (!row.code) reason = "missing_code"
    else if (!row.name) reason = "missing_name"
    else if (
      row.code.length > LIMITS.code ||
      row.name.length > LIMITS.name ||
      row.description.trim().length > LIMITS.description
    )
      reason = "too_long"
    else if (!/^\d{1,2}$/.test(row.credits)) reason = "invalid_credits"
    else if (!CATEGORIES.includes(row.category as CourseCategory)) reason = "invalid_category"
    else if (!Object.values(DELIVERY_ALIASES).includes(row.delivery_type as DeliveryType))
      reason = "invalid_delivery_type"
    else if (seen.has(row.code)) reason = "duplicate_in_file"
    else if (taken.has(row.code)) reason = "code_exists"
    if (row.code) seen.add(row.code)
    return { ...row, reason }
  })
}

export const STUDY_PROGRAM_FIELDS: FieldSpec<keyof Omit<StudyProgramImportRow, "line">>[] = [
  { key: "department", aliases: ["departemen", "department", "dept", "jurusan"], required: true },
  { key: "level", aliases: ["jenjang", "level"], required: true },
  { key: "name", aliases: ["nama", "name", "program studi", "prodi", "nama prodi", "nama_prodi"], required: true },
]

export const STUDY_PROGRAM_REASON_LABELS: Record<string, string> = {
  missing_department: "Departemen kosong",
  department_not_found: "Departemen tidak ditemukan (isi kode atau nama departemen)",
  invalid_level: "Jenjang tidak dikenal (D3, S.Tr., LJ)",
  missing_name: "Nama program studi kosong",
  name_too_long: "Nama program studi lebih dari 255 karakter",
  duplicate_in_file: "Program studi ganda di file",
  program_exists: "Program studi sudah terdaftar",
}

export const STUDY_PROGRAM_TEMPLATE =
  "departemen,jenjang,nama\nDTIK,S.Tr.,Teknik Informatika\nDTIK,D3,Teknik Informatika\n"

const LEVEL_ALIASES: Record<string, StudyProgramLevel> = {
  d3: "d3",
  "diploma 3": "d3",
  "s.tr.": "str",
  "s.tr": "str",
  str: "str",
  d4: "str",
  "sarjana terapan": "str",
  lj: "lj",
  "lanjut jenjang": "lj",
}

export function previewStudyProgramRows(
  rows: StudyProgramImportRow[],
  departments: Pick<Department, "code" | "name">[],
  existingLabels: string[],
): Previewed<StudyProgramImportRow>[] {
  const known = new Set(departments.flatMap((item) => [normalizeLabel(item.code), normalizeLabel(item.name)]))
  const taken = new Set(existingLabels.map(normalizeLabel))
  const seen = new Set<string>()
  return rows.map((raw) => {
    const level = LEVEL_ALIASES[normalizeLabel(raw.level)]
    const row = { ...raw, level: level ?? raw.level.trim(), name: raw.name.trim().replace(/\s+/g, " ") }
    const key = level && row.name ? normalizeLabel(`${LEVEL_LABELS[level]} ${row.name}`) : null
    let reason: string | null = null
    if (!row.department.trim()) reason = "missing_department"
    else if (!known.has(normalizeLabel(row.department))) reason = "department_not_found"
    else if (!level) reason = "invalid_level"
    else if (!row.name) reason = "missing_name"
    else if (row.name.length > 255) reason = "name_too_long"
    else if (key && seen.has(key)) reason = "duplicate_in_file"
    else if (key && taken.has(key)) reason = "program_exists"
    if (key) seen.add(key)
    return { ...row, reason }
  })
}

export const CLASS_FIELDS: FieldSpec<keyof Omit<ClassImportRow, "line">>[] = [
  { key: "course_code", aliases: ["kode_mk", "kode mk", "kode", "kode mata kuliah", "course_code"], required: true },
  { key: "nip", aliases: ["nip", "nip dosen", "nip_dosen"], required: true },
  { key: "academic_year", aliases: ["tahun", "tahun akademik", "tahun_akademik", "academic_year"], required: false },
  { key: "term", aliases: ["semester", "term"], required: false },
  { key: "schedule_day", aliases: ["hari", "day"], required: false },
  { key: "schedule_start_time", aliases: ["jam_mulai", "jam mulai", "mulai", "start"], required: false },
  { key: "schedule_end_time", aliases: ["jam_selesai", "jam selesai", "selesai", "end"], required: false },
  { key: "room", aliases: ["ruang", "ruangan", "room"], required: false },
]

export const CLASS_REASON_LABELS: Record<string, string> = {
  missing_course_code: "Kode mata kuliah kosong",
  course_not_found: "Kode mata kuliah tidak ditemukan",
  missing_nip: "NIP kosong",
  lecturer_not_found: "NIP dosen tidak ditemukan",
  lecturer_inactive: "Dosen nonaktif",
  incomplete_period: "Tahun dan semester harus diisi keduanya atau dikosongkan",
  invalid_year: "Tahun akademik tidak valid",
  invalid_term: "Semester tidak dikenal (Ganjil, Genap, Antara Ganjil, Antara Genap)",
  invalid_day: "Hari tidak dikenal (Senin–Sabtu)",
  invalid_time: "Jam tidak valid (format JJ:MM)",
  invalid_time_range: "Jam selesai harus setelah jam mulai",
  too_long: `Nama ruang maks. ${LIMITS.room} karakter`,
}

export const CLASS_TEMPLATE =
  "kode_mk,nip,tahun,semester,hari,jam_mulai,jam_selesai,ruang\nIF-201,198001012010011001,,,Senin,08:00,10:30,TC-301\nIF-201,198001012010011001,,,Rabu,13:00,15:30,TC-302\n"

const TERM_ALIASES: Record<string, Term> = {
  ganjil: "odd",
  odd: "odd",
  genap: "even",
  even: "even",
  "antara ganjil": "odd_short",
  odd_short: "odd_short",
  "antara genap": "even_short",
  even_short: "even_short",
}

function normalizeTime(value: string) {
  const match = value.trim().match(/^(\d{1,2})[.:](\d{2})$/)
  return match ? `${match[1].padStart(2, "0")}:${match[2]}` : value.trim()
}

function normalizeClassRow(row: ClassImportRow): ClassImportRow {
  const term = row.term.trim().toLowerCase().replace(/\s+/g, " ")
  const day = row.schedule_day.trim().toLowerCase()
  return {
    ...row,
    course_code: row.course_code.trim(),
    nip: row.nip.trim(),
    academic_year: row.academic_year.trim().split("/")[0],
    term: TERM_ALIASES[term] ?? term,
    schedule_day: DAYS.find((item) => item.toLowerCase() === day) ?? row.schedule_day.trim(),
    schedule_start_time: normalizeTime(row.schedule_start_time),
    schedule_end_time: normalizeTime(row.schedule_end_time),
    room: row.room.trim(),
  }
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

export function isNewAssignment(
  row: Pick<ClassImportRow, "course_code" | "nip">,
  courses: Pick<Course, "code" | "lecturers">[],
) {
  const course = courses.find((item) => item.code === row.course_code)
  return Boolean(course && row.nip && !course.lecturers.some((item) => item.nip === row.nip))
}

export function previewClassRows(
  rows: ClassImportRow[],
  courses: Pick<Course, "code" | "lecturers">[],
  lecturers: Pick<User, "id" | "role" | "nip" | "is_active">[],
): Previewed<ClassImportRow>[] {
  const byCode = new Map(courses.map((course) => [course.code, course]))
  const byNip = new Map(
    lecturers.filter((user) => user.role === "lecturer" && user.nip).map((user) => [user.nip, user]),
  )
  return rows.map((raw) => {
    const row = normalizeClassRow(raw)
    const course = byCode.get(row.course_code)
    const lecturer = byNip.get(row.nip)
    const year = Number(row.academic_year)
    const start = row.schedule_start_time
    const end = row.schedule_end_time
    let reason: string | null = null
    if (!row.course_code) reason = "missing_course_code"
    else if (!course) reason = "course_not_found"
    else if (!row.nip) reason = "missing_nip"
    else if (!lecturer) reason = "lecturer_not_found"
    else if (!lecturer.is_active) reason = "lecturer_inactive"
    else if (Boolean(row.academic_year) !== Boolean(row.term)) reason = "incomplete_period"
    else if (row.academic_year && !(/^\d{4}$/.test(row.academic_year) && year >= 2000 && year <= 2100))
      reason = "invalid_year"
    else if (row.term && !Object.values(TERM_ALIASES).includes(row.term as Term)) reason = "invalid_term"
    else if (row.schedule_day && !DAYS.includes(row.schedule_day)) reason = "invalid_day"
    else if ((start && !TIME_PATTERN.test(start)) || (end && !TIME_PATTERN.test(end))) reason = "invalid_time"
    else if (start && end && end <= start) reason = "invalid_time_range"
    else if (row.room.length > LIMITS.room) reason = "too_long"
    return { ...row, reason }
  })
}
